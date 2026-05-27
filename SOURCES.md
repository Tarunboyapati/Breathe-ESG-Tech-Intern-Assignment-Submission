# Ingest Source Research & Production Risks (SOURCES.md)

This section maps our research on messy corporate systems and identifies risks that would require mitigation in production.

---

## 1. SAP Fuel & Procurement Source
### Researched:
* Standard SAP ECC and S/4HANA material movement sheets (such as table `MSEG` for material movements, `EKPO` for purchase order details).
* Table structures exported by corporate sustainability managers using manual transactional queries.

### What We Learned:
* **Inconsistent Units**: Fields record fuel in `L`, `liters`, `GAL`, or `gallons` depending on regional plant preferences.
* **Mixed Languages**: German headers are highly common (e.g. `Menge` for quantity, `Werk` for plant, `Einheit` for unit) if the parent instance is hosted in Europe.
* **Missing Master Data**: Material descriptions are often brief (e.g. `Generator Fuel Vol1`) with empty supplier fields.

### Production Vulnerabilities & Breakage Points:
* **Custom SAP Transaction Sheets**: Multilingual customizations can break hardcoded regex headers.
* **Master Sourcing Gaps**: Sourcing chemicals without recorded purchase logs can result in zero carbon accounting, necessitating AI fallback classification systems.

---

## 2. Utility Invoices Portal Data
### Researched:
* Automated flat CSV logs downloadable from standard energy portals (e.g., PG&E, Electric, EDF).
* Invoices spanning multiple months.

### What We Learned:
* **Billing Period Shifts**: Meter invoices rarely align with corporate monthly reporting (e.g., billing from March 20th to May 11th).
* **Reading Typology**: Invoices often use "Estimated" readings to fill gaps, which reduces auditing compliance weight because actual consumption can be higher or lower.
* **Tariff Multi-layers**: Rates switch based on peak/off-peak and baseline demand, complicating direct carbon calculations.

### Production Vulnerabilities & Breakage Points:
* **Overlapping Duration Claims**: Splitting or double-counting invoice blocks spanning months can skew calculations without daily interpolation algorithms.
* **Tariff structure Changes**: Dynamic utility schedules can break rate-checking logic unless synced against live utility portal integrations.

---

## 3. Concur Travel & Accommodation Records
### Researched:
* Concur trip summaries containing air bookings, hotel stays, and ground transit.

### What We Learned:
* **Code-Only Routing**: Invoices only provide 3-letter IATA airport codes (e.g. CDG, LHR, JFK) instead of distances, demanding latitude/longitude lookups.
* **Cabin Multiplier Impact**: Carbon impact varies based on cabin seats (Premium economy, Business, First) due to floor space factors.
* **Hotel Stays on Nights**: Stays provide city and nights instead of energy usage, necessitating industry-average hotel factors.

### Production Vulnerabilities & Breakage Points:
* **Complex Multi-leg Voyages**: Multi-city flight routes (SFO-LHR-CDG-BLR) can crash simple origin-to-destination parsers unless segment arrays are decoded.
* **Duplicate Travel Expense Claims**: Employee credit card claims and travel booking reports can cause double-counting without strict duplicate invoice triggers.
