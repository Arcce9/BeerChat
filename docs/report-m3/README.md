# Finishing the Milestone 3 report
The PDF is `docs/Milestone-3-Report.pdf`; its source is `report.html` here.
1. Write your contribution statement: search `To be written by` in `report.html`, and fill the same in `README.md` ("Team & Milestone 3 Contributions").
2. Re-render from the repo root:
   `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --no-pdf-header-footer --virtual-time-budget=10000 --print-to-pdf="$PWD/docs/Milestone-3-Report.pdf" "file://$PWD/docs/report-m3/report.html"`
3. Repo owner: enable branch protection on `main` (require the "Typecheck, lint, unit tests + coverage" check) and Settings → Pages → Source: GitHub Actions.
