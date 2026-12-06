# Plot allotment letter

Open **Dashboard → Plot allotment letter** (`/forms/plot-allotment`), select a project, fill the highlighted entries, and choose **Print allotment letter**.

The layout follows `TAIBA CITY_plot-allotment.docx`: three A4 portrait pages with allotment details, payment schedule and terms, and the declaration, office approvals and contact information. The selected project's current name replaces the sample project throughout; its logo appears in the letterhead. No sample customer's personal information or office contact details are prefilled.

Applicant name, relative's name, postal address and CNIC carry into the declaration. Name and CNIC also carry into allotment details. Total price and down payment carry into the payment schedule. Amounts and dimensions are entered as text, including currency and units; the letter does not calculate a balance or validate a payment plan.

Printing hides field highlights, placeholders and input underlines, retaining table borders and physical signature lines. The letter remains English like the supplied template; dashboard controls follow the workspace language. On narrow screens, scroll horizontally within the paper preview.

Access requires `bookings.read` or `documents.manage`, plus access to the selected project. The page only reads project branding. Values remain in component memory and are cleared when leaving or changing projects, with the standard unsaved changes warning. Printing does not create bookings, allotments, payments or approval records. Browser print headers and footers should be disabled for the clean document layout.
