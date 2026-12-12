# Transfer form

Input underlines are stored separately in `public/forms/transfer-input-guides.svg`. They remain visible while entering data and are hidden in print mode. Signature lines, the page frame, and the remarks box remain on the printed form.

Dashboard → Transfer form opens `/forms/transfer` for staff with transfer request, transfer approval, or document management permission. A selected project is required. Enter the reference numbers, date, unit, assigner and assignee details, addresses and remarks directly on the paper layout, then print/save PDF.

The layout is derived from the supplied single-page `transfer_form.pdf` (614.5 × 794.5 PDF points). `public/forms/transfer-layout.svg` preserves its vector labels, rules, declaration, signatures and seal positions. The sample organisation name/logo/watermark were removed and replaced with the selected project's current name/logo, including the declaration's project name. No source-document instructions are executed. The form retains the original English printed labels.

Inputs are temporary client-side form data. They are not persisted to browser storage or submitted to the transfer API. Navigating away warns about unsaved entries. Printing does not transfer ownership, approve a transfer or insert a signature/seal. Leave signature and seal areas for authorised signing.

Print uses the source paper dimensions with zero page margins; browser print headers/footers should be disabled. The screen highlights editable fields; printed fields have no edit controls or highlights. Text is printed as vector SVG text and fitted to the available line width, retaining the original geometry. Project artwork is loaded before print starts. Missing artwork falls back to the project name.
