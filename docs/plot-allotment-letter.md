# Plot allotment letter

Open **Dashboard → Plot allotment letter** (`/forms/plot-allotment`), select a project, fill the highlighted entries, and choose **Save and print**.

The layout follows `TAIBA CITY_plot-allotment.docx`: three A4 portrait pages with allotment details, payment schedule and terms, and the declaration, office approvals and contact information. Project settings control whether the project name and logo appear. No sample customer's personal information or office contact details are prefilled.

Applicant name, relative's name, postal address and CNIC carry into the declaration. Name and CNIC also carry into allotment details. Total price and down payment carry into the payment schedule. Amounts and dimensions are entered as text, including currency and units; the letter does not calculate a balance or validate a payment plan.

Printing hides field highlights, placeholders and input underlines, retaining table borders and physical signature lines. The letter remains English like the supplied template; dashboard controls follow the workspace language. On narrow screens, scroll horizontally within the paper preview.

Access requires `bookings.read` or `documents.manage`, plus access to the selected project. Choose **Save and print** to store an encrypted copy of the entered fields in the project’s letter history before the print dialog opens. Staff with `documents.manage` can reopen the form in **Notices & letter history**. Printing the reopened form saves another copy with the current branding settings. Cancelling the print dialog keeps the saved record. Unsaved changes are cleared when you leave. Printing does not create bookings, allotments, payments or approval records. Browser print headers and footers should be disabled for the clean document layout.
