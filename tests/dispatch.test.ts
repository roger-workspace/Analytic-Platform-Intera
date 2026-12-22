import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { signedTicket } from "../src/server/connectors/live/dispatch";

it("accepts only signed scheduler tickets", () => {
  const id = randomUUID(),
    secret = randomBytes(32).toString("hex");
  const signature = createHmac("sha256", secret)
    .update("intera-live:" + id)
    .digest("hex");
  const ticket = id + "." + signature;
  expect(signedTicket(ticket, secret)).toBe(id);
  expect(signedTicket(ticket, undefined)).toBeNull();
  expect(signedTicket(null, secret)).toBeNull();
  expect(signedTicket(randomUUID() + "." + signature, secret)).toBeNull();
  expect(signedTicket("invalid", secret)).toBeNull();
  expect(signedTicket(ticket, randomBytes(32).toString("hex"))).toBeNull();
});
