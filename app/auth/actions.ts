"use server";

import process from "node:process";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isAllowedSelfRegistrationRole } from "@/lib/auth";
import { profileNameProblem } from "@/lib/profile-name";
import { authEmailCallback, otpEmailError, safeAuthNext } from "@/lib/auth-email-flow";
import {isApprovedPakistanCity} from "@/lib/approved-city";
import {registrationExtraFields} from "@/lib/registration-categories";
import { persistRegisteredCategoryDetails } from "@/lib/registration-persistence";

async function getEmailCallback(next?: string, errorPath = "/login") {
  const requestHeaders = await headers();
  const callback = authEmailCallback(requestHeaders.get("origin"), {
    isPreview: process.env.VERCEL_ENV === "preview",
    isDevelopment: !process.env.VERCEL_ENV && process.env.NODE_ENV === "development",
    deploymentUrl: process.env.VERCEL_URL,
    branchUrl: process.env.VERCEL_BRANCH_URL,
    productionUrl: process.env.NEXT_PUBLIC_SITE_URL,
  }, next);
  if (!callback) redirect(withMessage(errorPath, "error", "Email verification is not configured for this deployment. Contact support."));
  return callback;
}

function value(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim();
}

function withMessage(
  path: string,
  kind: "error" | "message",
  text: string,
) {
  const separator = path.includes("?") ? "&" : "?";

  return `${path}${separator}${kind}=${encodeURIComponent(text)}`;
}

function ensureConfigured(path: string) {
  if (!isSupabaseConfigured()) {
    redirect(
      withMessage(
        path,
        "error",
        "Backend is not configured yet.",
      ),
    );
  }
}

/**
 * Security gate for authenticated sessions.
 *
 * A suspended VetConnect account must not retain application access
 * merely because a valid Supabase session already exists.
 *
 * If the authenticated profile is suspended:
 * 1. terminate the Supabase session;
 * 2. redirect to login;
 * 3. show a clear suspension message.
 */
async function blockSuspendedAccount(
  supabase: Awaited<ReturnType<typeof createClient>>,
  path: string,
) {
  const { data: claimsData, error: claimsError } =
    await supabase.auth.getClaims();

  const claims = claimsData?.claims;

  const userId =
    typeof claims?.sub === "string"
      ? claims.sub
      : null;

  if (claimsError || !userId) {
    await supabase.auth.signOut({scope:"local"});
    redirect(withMessage(path,"error","Unable to verify your account session. Please sign in again."));
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("account_status")
    .eq("id", userId)
    .maybeSingle();

  if (profileError || !profile) {
    await supabase.auth.signOut({scope:"local"});
    redirect(withMessage(path,"error","Unable to verify your account status. Contact support if this continues."));
  }
  if (profile.account_status === "suspended") {
    await supabase.auth.signOut();

    redirect(
      withMessage(
        path,
        "error",
        "Your VetConnect account is suspended. Contact VetConnect support.",
      ),
    );
  }
}

export async function loginAction(formData: FormData) {
  ensureConfigured("/login");

  const email = value(formData, "email").toLowerCase();
  const password = value(formData, "password");
  const nextValue = value(formData, "next");

  const next = safeAuthNext(nextValue);

  if (!email || !password) {
    redirect(
      withMessage(
        "/login",
        "error",
        "Enter your email and password.",
      ),
    );
  }

  const supabase = await createClient();

  const { error } =
    await supabase.auth.signInWithPassword({
      email,
      password,
    });

  if (error) {
    redirect(
      withMessage(
        "/login",
        "error",
        error.message,
      ),
    );
  }

  await blockSuspendedAccount(
    supabase,
    "/login",
  );

  revalidatePath("/", "layout");
  redirect(next);
}

export async function requestLoginOtpAction(
  formData: FormData,
) {
  ensureConfigured("/login");

  const email = value(
    formData,
    "email",
  ).toLowerCase();

  const nextValue = value(
    formData,
    "next",
  );

  const next = safeAuthNext(nextValue);

  if (!email) {
    redirect(
      withMessage(
        "/login",
        "error",
        "Enter your email address.",
      ),
    );
  }

  const supabase = await createClient();

  const { error } =
    await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: await getEmailCallback(next),
        shouldCreateUser: false,
      },
    });

  if (error) {
    redirect(
      withMessage(
        "/login",
        "error",
        otpEmailError(error),
      ),
    );
  }

  redirect(
    `/verify-email?mode=login&email=${encodeURIComponent(
      email,
    )}&next=${encodeURIComponent(
      next,
    )}&message=${encodeURIComponent(
      "Check your email for a sign-in link or verification code.",
    )}`,
  );
}

export async function requestRegistrationOtpAction(
  formData: FormData,
) {
  ensureConfigured("/register");

  const fullName = value(
    formData,
    "full_name",
  );

  const email = value(
    formData,
    "email",
  ).toLowerCase();

  const role = value(
    formData,
    "role",
  );

  const city = value(
    formData,
    "city",
  );

  const phone = value(
    formData,
    "phone",
  );

  const pvmcNumber = value(
    formData,
    "pvmc_number",
  );

  const organizationName = value(
    formData,
    "organization_name",
  );

  const registrationIntent = value(
    formData,
    "registration_intent",
  );

  const isClinicRegistration =
    registrationIntent === "clinic" &&
    role === "company";

  const registrationPath =
    isClinicRegistration
      ? "/register?role=company&intent=clinic"
      : "/register";

  const registrationNext =
    isClinicRegistration
      ? "/dashboard/clinics"
      : role === "company"
        ? "/dashboard/company"
        : "/dashboard";

  if (!fullName || !email || !role) {
    redirect(
      withMessage(
        registrationPath,
        "error",
        "Complete all required fields.",
      ),
    );
  }

  const nameProblem = profileNameProblem(fullName);
  if (nameProblem) redirect(withMessage(registrationPath, "error", nameProblem));

  if (!isAllowedSelfRegistrationRole(role)) {
    redirect(
      withMessage(
        registrationPath,
        "error",
        "Choose a valid account type.",
      ),
    );
  }

  if (
    isClinicRegistration &&
    !organizationName
  ) {
    redirect(
      withMessage(
        registrationPath,
        "error",
        "Enter the clinic or veterinary hospital name.",
      ),
    );
  }

  const approvedCity = role==="company" && !isClinicRegistration && await isApprovedPakistanCity(await createClient(),city,value(formData,"province"));
  const extras=registrationExtraFields(formData,role,isClinicRegistration?"clinic":"",approvedCity);
  if(extras.error)redirect(withMessage(registrationPath,"error",extras.error));

  const supabase = await createClient();

  const { error } =
    await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: await getEmailCallback(registrationNext, registrationPath),
        shouldCreateUser: true,
        data: {
          full_name: fullName,
          role,
          city,
          phone,
          pvmc_number: pvmcNumber,
          ...extras.data,
          registration_details_pending: true,
          organization_name:
            organizationName,
          registration_intent:
            isClinicRegistration
              ? "clinic"
              : "",
        },
      },
    });

  if (error) {
    redirect(
      withMessage(
        registrationPath,
        "error",
        otpEmailError(error),
      ),
    );
  }

  redirect(
    `/verify-email?mode=register&email=${encodeURIComponent(
      email,
    )}&next=${encodeURIComponent(
      registrationNext,
    )}&message=${encodeURIComponent(
      isClinicRegistration
        ? "Check your email for a clinic registration confirmation link or code."
        : "Check your email for a VetConnect confirmation link or code.",
    )}`,
  );
}


export async function resendEmailOtpAction(
  formData: FormData,
) {
  ensureConfigured("/login");

  const email = value(
    formData,
    "email",
  ).toLowerCase();

  const mode =
    value(formData, "mode") === "register"
      ? "register"
      : "login";

  const nextValue = value(
    formData,
    "next",
  );

  const next = safeAuthNext(nextValue);

  if (!email) {
    redirect(
      withMessage(
        "/login",
        "error",
        "Enter your email address.",
      ),
    );
  }

  const supabase = await createClient();

  const { error } =
    await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: await getEmailCallback(next),
        // Resend only for an existing account; never create an account without its original draft.
        shouldCreateUser: false,
      },
    });

  if (error) {
    redirect(
      `/verify-email?mode=${mode}&email=${encodeURIComponent(
        email,
      )}&next=${encodeURIComponent(
        next,
      )}&error=${encodeURIComponent(
        otpEmailError(error),
      )}`,
    );
  }

  redirect(
    `/verify-email?mode=${mode}&email=${encodeURIComponent(
      email,
    )}&next=${encodeURIComponent(
      next,
    )}&message=${encodeURIComponent(
      "Check your email for the latest verification link or code.",
    )}`,
  );
}

export async function verifyEmailOtpAction(
  formData: FormData,
) {
  ensureConfigured("/login");

  const email = value(
    formData,
    "email",
  ).toLowerCase();

  const token = value(
    formData,
    "token",
  ).replace(/\s/g, "");

  const mode =
    value(formData, "mode") === "register"
      ? "register"
      : "login";

  const nextValue = value(
    formData,
    "next",
  );

  const next = safeAuthNext(nextValue);

  if (
    !email ||
    !/^\d{6,10}$/.test(token)
  ) {
    redirect(
      `/verify-email?mode=${mode}&email=${encodeURIComponent(
        email,
      )}&next=${encodeURIComponent(
        next,
      )}&error=${encodeURIComponent(
        "Enter the complete verification code.",
      )}`,
    );
  }

  const supabase = await createClient();

  const { error } =
    await supabase.auth.verifyOtp({
      email,
      token,
      type: "email",
    });

  if (error) {
    redirect(
      `/verify-email?mode=${mode}&email=${encodeURIComponent(
        email,
      )}&next=${encodeURIComponent(
        next,
      )}&error=${encodeURIComponent(
        "The code is invalid or has expired. Request a new code and try again.",
      )}`,
    );
  }

  await blockSuspendedAccount(
    supabase,
    "/login",
  );

  if(next!=="/update-password"){
    const {data:current}=await supabase.auth.getUser();
    if(current.user?.user_metadata?.registration_details_pending===true &&
       (next !== "/dashboard/company" || current.user.user_metadata.role === "company")){
      const issue=await persistRegisteredCategoryDetails(supabase,current.user.id,current.user.user_metadata);
      if(issue) redirect(`/register/complete?error=${encodeURIComponent(issue)}`);
      redirect("/register/complete");
    }
  }

  revalidatePath("/", "layout");

  redirect(next);
}

export async function registerAction(
  formData: FormData,
) {
  ensureConfigured("/register");

  const fullName = value(
    formData,
    "full_name",
  );

  const email = value(
    formData,
    "email",
  ).toLowerCase();

  const password = value(
    formData,
    "password",
  );

  const confirmPassword = value(
    formData,
    "confirm_password",
  );

  const role = value(
    formData,
    "role",
  );

  const city = value(
    formData,
    "city",
  );

  const phone = value(
    formData,
    "phone",
  );

  const pvmcNumber = value(
    formData,
    "pvmc_number",
  );

  const organizationName = value(
    formData,
    "organization_name",
  );

  const registrationIntent = value(
    formData,
    "registration_intent",
  );

  const isClinicRegistration =
    registrationIntent === "clinic" &&
    role === "company";

  const registrationPath =
    isClinicRegistration
      ? "/register?role=company&intent=clinic"
      : "/register";

  const registrationNext =
    isClinicRegistration
      ? "/dashboard/clinics"
      : role === "company"
        ? "/dashboard/company"
        : "/dashboard";

  if (
    !fullName ||
    !email ||
    !password ||
    !role
  ) {
    redirect(
      withMessage(
        registrationPath,
        "error",
        "Complete all required fields.",
      ),
    );
  }

  const nameProblem = profileNameProblem(fullName);
  if (nameProblem) redirect(withMessage(registrationPath, "error", nameProblem));

  if (!isAllowedSelfRegistrationRole(role)) {
    redirect(
      withMessage(
        registrationPath,
        "error",
        "Choose a valid account type.",
      ),
    );
  }

  if (
    isClinicRegistration &&
    !organizationName
  ) {
    redirect(
      withMessage(
        registrationPath,
        "error",
        "Enter the clinic or veterinary hospital name.",
      ),
    );
  }

  if (password.length < 8) {
    redirect(
      withMessage(
        registrationPath,
        "error",
        "Password must contain at least 8 characters.",
      ),
    );
  }

  if (password !== confirmPassword) {
    redirect(
      withMessage(
        registrationPath,
        "error",
        "Passwords do not match.",
      ),
    );
  }

  const approvedCity = role==="company" && !isClinicRegistration && await isApprovedPakistanCity(await createClient(),city,value(formData,"province"));
  const extras=registrationExtraFields(formData,role,isClinicRegistration?"clinic":"",approvedCity);
  if(extras.error)redirect(withMessage(registrationPath,"error",extras.error));

  const supabase =
    await createClient();

  const { data, error } =
    await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: await getEmailCallback(registrationNext, registrationPath),
        data: {
          full_name: fullName,
          role,
          city,
          phone,
          pvmc_number: pvmcNumber,
          ...extras.data,
          registration_details_pending: true,
          organization_name:
            organizationName,
          registration_intent:
            isClinicRegistration
              ? "clinic"
              : "",
        },
      },
    });

  if (error) {
    redirect(
      withMessage(
        registrationPath,
        "error",
        error.message,
      ),
    );
  }

  if (!data.session) {
    redirect(`/verify-email?mode=register&email=${encodeURIComponent(email)}&next=${encodeURIComponent(registrationNext)}&message=${encodeURIComponent("Check your email for a confirmation link or verification code.")}`);
  }

  await blockSuspendedAccount(
    supabase,
    "/login",
  );

  const {data:registered}=await supabase.auth.getUser();
  if(registered.user?.user_metadata?.registration_details_pending===true){
    const issue=await persistRegisteredCategoryDetails(supabase,registered.user.id,registered.user.user_metadata);
    if(issue) redirect(`/register/complete?error=${encodeURIComponent(issue)}`);
  }

  revalidatePath("/", "layout");

  redirect("/register/complete");
}


export async function requestPasswordResetAction(
  formData: FormData,
) {
  ensureConfigured(
    "/forgot-password",
  );

  const email = value(
    formData,
    "email",
  ).toLowerCase();

  if (!email) {
    redirect(
      withMessage(
        "/forgot-password",
        "error",
        "Enter your email address.",
      ),
    );
  }

  const supabase =
    await createClient();

  const { error } =
    await supabase.auth.resetPasswordForEmail(
      email,
      {
        redirectTo: await getEmailCallback("/update-password", "/forgot-password"),
      },
    );

  if (error) {
    redirect(
      withMessage(
        "/forgot-password",
        "error",
        error.message,
      ),
    );
  }

  redirect(
    withMessage(
      "/forgot-password",
      "message",
      "If this email is registered, a password reset message has been sent.",
    ),
  );
}

export async function updatePasswordAction(
  formData: FormData,
) {
  ensureConfigured(
    "/update-password",
  );

  const password = value(
    formData,
    "password",
  );

  const confirmPassword = value(
    formData,
    "confirm_password",
  );

  if (password.length < 8) {
    redirect(
      withMessage(
        "/update-password",
        "error",
        "Password must contain at least 8 characters.",
      ),
    );
  }

  if (password !== confirmPassword) {
    redirect(
      withMessage(
        "/update-password",
        "error",
        "Passwords do not match.",
      ),
    );
  }

  const supabase =
    await createClient();

  await blockSuspendedAccount(
    supabase,
    "/login",
  );

  const { error } =
    await supabase.auth.updateUser({
      password,
    });

  if (error) {
    redirect(
      withMessage(
        "/update-password",
        "error",
        error.message,
      ),
    );
  }

  await supabase.auth.signOut();

  revalidatePath("/", "layout");

  redirect(
    withMessage(
      "/login",
      "message",
      "Password updated. You can now sign in.",
    ),
  );
}

export async function signOutAction() {
  if (isSupabaseConfigured()) {
    const supabase =
      await createClient();

    const {error}=await supabase.auth.signOut();
    if(error){
      revalidatePath("/", "layout");
      redirect("/login?logout=failed&error=Sign%20out%20could%20not%20be%20confirmed.%20Please%20retry.");
    }
  }

  revalidatePath("/", "layout");

  redirect("/");
}

// End the current browser session before requesting credentials for another account.
export async function switchAccountAction() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const {error} = await supabase.auth.signOut({scope:"local"});
    if (error) redirect("/dashboard?error=Unable%20to%20switch%20account.%20Please%20try%20again.");
  }
  revalidatePath("/", "layout");
  redirect("/login");
}
