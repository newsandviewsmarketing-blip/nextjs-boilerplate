# VetConnect customer forms in PR #190

| Form | Entry point | Saved and reused information |
| --- | --- | --- |
| Customer registration and email OTP | `/register` and `/verify-email` | The existing registration and confirmation flow retains the same account. Active verified customers are redirected from the former completion form to their dashboard. |
| Customer dashboard and account settings | `/dashboard/customer` and `/dashboard?section=account` | Show the saved name, email, phone, city/province and animal interests. Use account settings to edit contact information. |
| Optional location | Customer dashboard | Press Use my current location, allow browser access and explicitly save. The owner can open the pin in Google Maps or remove it. Manual city remains available. The saved pin is not shared with the supplier or veterinarian. |
| My Animals | `/dashboard/customer/animals` | Add and list multiple private animals, herds and flocks by name, species and optional breed or strain. Uses the existing clinical animal identifiers where the candidate schema is installed. |
| Standard veterinarian appointment | `/vets/[id]`, where booking is enabled | Contact fields are prefilled. Select a saved animal or enter a species, pick date and time, select visit type and provide a reason. With a saved animal, the request and animal link are saved in one database transaction. |
| Reviewed veterinary service appointment | `/vets/[id]/service-appointment` | Contact fields are prefilled. This form continues to use the approved service species and date/time. |
| Marketplace product request | `/marketplace/[slug]#request` | Sign in first. The product page uses saved contact information and city. The supplier receives the request type, quantity, dispatch address and message in the existing company inbox. This is a request to the supplier. |

## Release and verification

Apply `20261207122500_customer_location_and_animals.sql` to isolated staging before verifying the updated forms. Test new and existing OTP customers and test denied geolocation. Verify that records and location survive reload with the same account, a second account cannot access them, a booking links the selected animal, and an approved supplier sees a quote request. Verify the already installed animal schema variant as well as a fresh deployment. Production deployment needs coordinated migration and application rollout.

Clinical records, vaccinations and follow-up schedules remain part of the separate clinical workflow. Payment processing, automatic dispatch and stock reservation are outside the enquiry form.


## Appointment email, doctor approval and payment slip

- For every enabled booking category, save the request as pending and queue an email for the assigned veterinarian. Include the booking reference, customer name, service or category, visit mode, and requested date and time in Pakistan Standard Time. Link to the signed-in appointment dashboard. Keep contact details, exact home location, clinical notes and attachments in the authorized dashboard.
- On mobile and desktop, the assigned veterinarian signs in to confirm, decline or propose a new time. Recheck availability and veterinarian eligibility on confirmation. Notify the customer of the decision and display the same appointment state in both dashboards.
- Show the fee, payment timing and amount due on the appointment. Keep appointment state and payment state separate. A manual payment slip belongs to the appointment, is visible only to authorized parties, and stays under review until verified. Show payment status and a receipt after verification or a verified gateway callback. The sequence can support payment before or after confirmation according to the service policy.
- Test pending request to email delivery to mobile approval to customer notification. Test duplicate submissions, unavailable slots, upload failure, receipt visibility and payment reconciliation.
- Current implementation includes generic notification queueing and the veterinarian confirmation action. Adding the booking details to the email and implementing the appointment payment schedule, slip upload and verification remain open.
