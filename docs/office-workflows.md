# PMS office workflows and requirements audit

Reviewed on 25 December 2026. Changes are in the frontend and backend workspaces. The migration has been applied to the local Docker database. The local API and worker run in Docker and the frontend runs through Vite.

## What staff can do

| Requirement | Previously available | Changes and where to find them |
| --- | --- | --- |
| Project overview | Project directory, dashboard charts and land records | **Projects** is the first item under **Property & Deals** in the sidebar. Review available units, available plots and planned plots remaining. Open a project for status counts, charts and land use. An available plot is already in inventory. Remaining planned plots count the gap between the plan and recorded plots. |
| Project settings | Project details, logo and a limited list of marla sizes | In **Settings**, enter, edit or clear license number, NTN and registration number. Choose 270 square feet per marla or a positive custom value with up to four decimal places. Project area retains its existing two-decimal precision. Set notice bank details and toggle the printed project name and logo independently. |
| Property purchases and inventory | Both entry paths existed. A purchase could leave a new property blocked. | Use **Record a purchase** to track seller costs and amounts owed. Use **Add to inventory** for a direct listing. New inventory starts available through either route. Voiding a purchase can still block the unit. Phase and site location can be left blank. Changing a price preserves charges when omitted. |
| Navigation and terms | Installment plans, booking records and accounting codes | **Bookings** opens installment plans, **Sales** opens the booking records. Customer and seller labels include buyer and purchase wording. Owners’ capital and money owed explain equity and liabilities. Transfer inputs identify the current and new owners. The original printed transfer artwork keeps its legal labels. |
| Partners | Partners and capital transactions | Enter an optional CNIC and share percentage. The CNIC is encrypted. Combined project shares cannot exceed 100%. Edit partners or remove unused ones. |
| Customer profile | Registration and customer records | The profile shows the project name. Use **Nominees** to add, edit or delete a nominee. Save the nominee first, then use **Upload ID or document** for a photo, passport or supported file. Manage linked files in customer documents before deleting the nominee. Portal sharing is blocked. |
| Vendor and supplier records | Shared contacts and a restricted payment selector | Separate vendor and supplier pages support adding, editing and removing unused contacts. A contact with both roles appears in both views. Supplier payments search the project's contacts across pages, including sellers. |
| Supplier payments | Posting, vouchers and reversals | Edit makes a reversal and replacement in one transaction. A failed replacement leaves the original posted. **Delete payment** reverses the posting and retains its history. |
| Statements | Customer ledger, supplier statement and report exports | Open the new buyer statement from a customer or **Customer ledger**. Open the seller / purchase statement from a vendor or supplier. Choose a single file or all files, then print in landscape. See reconciliation below. |
| Payment reminders and letters | Scheduled generic reminders, templates and printable forms | Open **Documents → Notices & letter history** to prepare a reminder, first, second, third or final notice, a surcharge waiver or a cancellation letter. Review unpaid installments and prior records before issuing. |
| Letter records | Manual forms previously held values only on screen | **Save and print** saves allotment, possession and transfer entries before printing. Reopen saved forms, notices and generated template records from the project history. The saved form fields are encrypted. Reprinting a reopened form saves another version using the current project branding. |
| Reference numbers | Fixed series | **Settings → Configure numbering** controls the prefix, minimum digits and next number for customers, bookings, sales invoices, receipts and purchases. Each series runs across all projects and can only advance. Existing records keep their references. New bookings receive invoice numbers. |
| System users | Activation, deactivation and access changes | Project access is optional at creation. Select **Add project** now or use **Change access** later. Super Admins can find unassigned staff and search by role. In the row menu, **Delete system user** permanently removes an unused staff account after confirmation. Own accounts and Super Admins are protected. Use **Deactivate account** for accounts with sign-ins or linked activity. |
| Roles and permissions | Existing permission checks and role assignments | Edit role names and grants, remove grants and delete unassigned roles. Super Admin and the application's permission definitions are protected. |
| Edit and delete | Coverage varied by record type | Added controls for contacts, partners, nominees, supplier payments, unused customer records, bank accounts, chart accounts, open unused periods, document templates and plan templates. Open **Manage plan templates** from the plans page. Template changes create versions. Linked records, locked periods and system accounts have restrictions. Posted journals, approvals and transaction history retain their controls. Unused staff accounts can be deleted independently of project assignment. Unrestricted deletion across all screens remains outside this implementation. |

## Reconcile a statement

The printout includes date, description, invoice or receipt reference, plot, marla, rate per marla, amount, installment, down payment, debit, credit, running balance and totals. The header uses available party and property details and masks the CNIC. The rate is contract amount divided by marla. Conversion from square feet needs the project's conversion factor.

- Buyer balance equals debits less credits for active confirmed bookings and cleared receipts. A contractual down payment is shown for reference. Only a recorded payment reduces the balance.
- Seller balance equals credits less debits for posted purchases and payments. The all-files view includes applicable expenses. Reversed payments are excluded. Purchase records have no installment plan or contractual down payment, so those fields stay blank.
- The supplied example gives 5.5 × 715,000 = 3,932,500. The configured 25% down payment is 983,125. Receipt 193 credits 1,583,634 and leaves **2,348,866**.
- The existing payment receipt already includes the project identity, receipt reference and status, payment amount, method, payment and issue dates, customer and booking details, reversal indication and signature lines. The uploaded photo shows a running statement. A standalone payment receipt sample was unavailable for a visual comparison.

## Issue a notice

1. Confirm the selected project, bank details, customer contact information and consent. Select a booking and a notice stage. Staff choose the stage. There is no automatic escalation schedule.
2. Review the preview. A reminder includes overdue amounts and the next unpaid due date. Escalation notices require overdue installments. Supply approved terms for a waiver. A cancellation letter requires a completed cancellation and cannot cancel a booking. Confirm the agreement date, deadline and any additional wording.
3. Choose **Save and print**, **Save and email** or **Prepare WhatsApp**. Email queues text for the configured worker. WhatsApp opens a prefilled message for staff to review and send. The link assumes Pakistan's +92 prefix for local mobile numbers. These channels send message text without a PDF attachment. Both require consent and a contact destination.
4. Review **Saved letters**. Saving records the reference, time, staff identifier and contents. A print request, queued email or prepared WhatsApp message does not prove delivery. Cancelling the print dialog retains the saved record.

The supplied notice scans guided the layout and history fields. The reminder wording also draws on [payment reminder examples](https://www.abusinessresource.com/free-business-templates/invoice-and-accounting-templates/payment-reminder-letter.html). Sample identities, account numbers, signatures and seals are excluded. Have the responsible office approve deadlines and wording before use.

## Rollout checklist

1. Back up the target database and verify the application's existing encryption key is available to the API and worker. Rehearse the upgrade on a staging copy. Use the normal release process for both repositories.
2. In **BE**, run `npm run db:generate` and `npm run build`. Apply `npm run db:migrate` to the intended database during rollout. The new migration is `202612250001_pms_workflows`. Restart the matching API and worker. In **FE**, run `npm run build` and publish the matching build. Avoid running a development seed against production.
3. Verify staff access. Letter history requires `documents.manage`. Preparing notices also requires `bookings.read`. Nominee uploads require `customers.update`, `customers.view_sensitive` and `documents.manage`. Numbering requires `settings.manage`.
4. Review each project's conversion factor, registration fields, letterhead, payment instructions and numbering choices. Confirm email configuration, Redis and the notification worker with an internal test recipient. Verify private document storage. Check paper alignment on the office printer with browser headers and footers disabled.
5. Reconcile a buyer and supplier against existing ledgers before rollout. Test a corrected supplier payment, a nominee upload and reopening a saved form. Keep an export or backup before reverting a release that has accepted new records.

## Verification in this workspace

Both builds and lint checks passed. Automated tests passed across the frontend (106), backend unit suite (168) and the earlier backend integration run (34). The migration and integrations ran against isolated PostgreSQL and Redis. Browser checks used fixture data and confirmed the nominee form opened and the sample buyer statement, notice and possession slip each fit on one printed page. Live customer delivery, production data and physical printers were outside these checks. Some new screens use English. The frontend build emitted a bundle-size warning and the PostgreSQL driver reported a deprecation warning during integration testing.
