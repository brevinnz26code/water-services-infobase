# Water Services Provider InfoBase

A static website covering New Zealand's 39 water services providers under Local Water Done Well. It has:

- **Providers**: a directory of every provider, grouped by delivery model, region or name. Each provider has its own page with key figures, 10-year revenue and expenditure, capex by purpose and by water service, DIA's assessment findings, and its documents.
- **Analytics**: totals, a comparison of the delivery models (medians), a ranking chart you can switch between 18 metrics, a chart of capex against revenue per connection, and a sortable table of all metrics with CSV download.
- **Documents**: 485 documents in six categories (Foundation Documents; Planning and Accountability; Media Releases; Board and Governance Meetings; Directors and Leadership; Background), with search and filters by provider and document type. You can read media releases and background pages on the site.
- **A delivery model filter** in the header (IBU, single-council WSO, multi-council WSO). It applies to every tab.

There are no dependencies or build steps. Open `index.html` or serve the folder.

## Data

`assets/data.js` is generated from the source documents (not included in this repository) by the scripts in `tools/`:

1. `tools/extract.sh` turns each PDF or Word file into text using `pdftotext`.
2. `tools/dia.pl` reads the standard summary page of each DIA assessment report: population, connections, per-connection measures, charges, debt ratios, water loss and capex by category.
3. `tools/wsdp.pl` reads the 10-year projected financial statements in each Water Services Delivery Plan.
4. `data/providers.config.json` maps each provider to its councils, source folder, assessment report and plans. It also holds the values that were checked or extracted by hand.
5. `tools/build.pl` merges these and indexes the documents into `assets/data.js`.

Definitions and known gaps are listed on the site's **Sources and method** page.

## Linking to the original files

The PDFs and Word files are not published. To open them from the site locally, copy the source folders (`IBUs/`, `Multi Council WSOs/`, `Single Council WSOs/`) into `documents/` and set `docsBase: "documents/"` in `assets/config.js`.
