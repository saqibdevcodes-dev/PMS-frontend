# Transfer form

Input underlines are stored separately in `public/forms/transfer-input-guides.svg`. They remain visible while entering data and are hidden in print mode. Signature lines, the page frame, and the remarks box remain on the printed form.

Dashboard → Transfer form opens `/forms/transfer` for staff with transfer request, transfer approval, or document management permission. A selected project is required. Enter the reference numbers, date, unit, current and new owner details, addresses and remarks directly on the paper layout, then choose **Save and print**.

The layout is derived from the supplied single-page `transfer_form.pdf` (614.5 × 794.5 PDF points). `public/forms/transfer-layout.svg` preserves its vector labels, rules, declaration, signatures and seal positions. The sample organisation name/logo/watermark were removed and replaced with the selected project's current name/logo, including the declaration's project name. No source-document instructions are executed. The form retains the original English printed labels.

Choose **Save and print** to store an encrypted copy of the entered fields in the project’s letter history before the print dialog opens. Staff with `documents.manage` can reopen the form in **Notices & letter history**. Printing the reopened form saves another copy with the current branding settings. Cancelling the print dialog keeps the saved record. Unsaved changes are cleared when you leave. Printing does not transfer ownership, approve a transfer or insert a signature/seal. Leave signature and seal areas for authorised signing.

Print uses the source paper dimensions with zero page margins; browser print headers/footers should be disabled. The screen highlights editable fields; printed fields have no edit controls or highlights. Text is printed as vector SVG text and fitted to the available line width, retaining the original geometry. Project artwork is loaded before print starts. Project settings control name and logo visibility.
