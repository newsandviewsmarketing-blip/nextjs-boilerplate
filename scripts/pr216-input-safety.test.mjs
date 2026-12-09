import {test} from "node:test";
import assert from "node:assert/strict";
import {isAppointmentDate,isAppointmentTime,isAppointmentId,isBookingMode} from "../lib/appointment-input.ts";
import {pakistanDate,isOpenJob} from "../lib/public-indexing.ts";

test("appointment date rejects nonexistent dates and malformed values",()=>{
  for(const value of ["2026-02-29","2026-04-31","2026-13-01","2026-00-01","2026-12-9","",null,undefined,"9999-01-01"]) assert.equal(isAppointmentDate(value),false);
  for(const value of ["2024-02-29","2026-12-09"]) assert.equal(isAppointmentDate(value),true);
});
test("appointment time, identifiers and supported modes are validated",()=>{
  for(const time of ["00:00","09:05","23:59"]) assert.equal(isAppointmentTime(time),true);
  for(const time of ["24:00","12:60","9:05","12:00:00",""]) assert.equal(isAppointmentTime(time),false);
  assert.equal(isAppointmentId("12345678-1234-1234-1234-123456789abc"),true);
  assert.equal(isAppointmentId("-".repeat(36)),false);
  for(const mode of ["online","home_visit","farm_visit"]) assert.equal(isBookingMode(mode),true);
  assert.equal(isBookingMode("unrecognized"),false);
});
test("job deadline uses Pakistan date at UTC day boundary",()=>{
  const today=pakistanDate(new Date("2026-12-08T19:00:00Z"));
  assert.equal(today,"2026-12-09");
  assert.equal(isOpenJob("2026-12-08",today),false);
  assert.equal(isOpenJob("2026-12-09",today),true);
  assert.equal(isOpenJob(null,today),true);
});
