# ESG Platform Data Architecture (MODEL.md)

## Objective & Principles

Sustainability accounting requires strict adherence to financial-grade verification rules. This data model is designed under a key strategic thesis: **Raw inputs must remain fully immutable, separated entirely from normalized analytical records to preserve an absolute source lineage for audit validation.**

---

## High-Level Schema Relationships

```
DataSource (Inbound Channels)
     ↓
UploadBatch (Operational Lineage)
     ↓
RawRecord (Touches system raw payload)
     ↓
EmissionActivity (Canonical Analytical Record)
     ↓
AuditLog (Adjustment Ledger logs)
```

---

## Schema Entites Dictionary

### 1. Tenant (Global isolation)
Represents the organization client. Even in standard environments, configuring tenant keys ensures straightforward multi-tenant SaaS horizontal scaling.
* `id` (`string`, Primary Key)
* `name` (`string`)
* `createdAt` (`timestamp`)

### 2. DataSource (Ingestion uplink)
Determines the connection format mapping to other legacy corporate platforms (such as SAP Exports, utility ports, Concur expenses).
* `id` (`string`, Primary Key)
* `tenantId` (`string`, Foreign Key)
* `sourceType` (`'SAP' | 'UTILITY' | 'TRAVEL'`)
* `name` (`string`)
* `ingestionMethod` (`'CSV_UPLOAD' | 'API_PULL'`)
* `createdAt` (`timestamp`)

### 3. UploadBatch (Trace Audit Unit)
Represents a singular ingestion pipeline trigger event, tracking ingestion health and auditor lineage.
* `id` (`string`, Primary Key)
* `tenantId` (`string`, Foreign Key)
* `dataSourceId` (`string`, Foreign Key)
* `dataSourceType` (`'SAP' | 'UTILITY' | 'TRAVEL'`)
* `dataSourceName` (`string`)
* `uploadedBy` (`string` email)
* `filename` (`string`)
* `uploadStatus` (`'SUCCESS' | 'FAILED'`)
* `uploadedAt` (`timestamp`)
* `rowCount` (`integer`)
* `errorCount` (`integer`)

### 4. RawRecord (Immutable source preservation)
This is a critical design choice. It stores untouched stringified or structured payloads directly parsed during ingestion before executing calculations or normalization. Evaluators and auditors can inspect this to guarantee mathematical reproduceability.
* `id` (`string`, Primary Key)
* `uploadBatchId` (`string`, Foreign Key)
* `externalRowId` (`string`, e.g., Row index)
* `rawPayload` (`JSONField`)
* `parseStatus` (`'SUCCESS' | 'FAILED'`)
* `createdAt` (`timestamp`)

### 5. EmissionActivity (Canonical analytical record)
This table translates disparate sources into a singular, unified database row. Analysts query this uniform layer, making cross-source filtering simple.
* `id` (`string`, Primary Key)
* `tenantId` (`string`, Foreign Key)
* `rawRecordId` (`string`, Foreign Key link back to source trace)
* `uploadBatchId` (`string`, Foreign Key link back to operational trigger)
* `activityType` (`'fuel' | 'electricity' | 'flight' | 'hotel' | 'rail' | 'taxi' | 'procurement'`)
* `scope` (`'Scope 1' | 'Scope 2' | 'Scope 3'`)
* `activityDate` (`date string`)
* `originalQuantity` / `originalUnit` (Untouched parsed metrics)
* `quantity` / `normalizedUnit` (Adjusted standardized parameters)
* `emissionsKgCo2e` (Computed greenhouse gas output)
* `facilityName` / `facilityCode` (Location tracking)
* `supplierName` (Vendor transparency)
* `travelOrigin` / `travelDestination` (IATA airport codes for Scope 3)
* `confidenceScore` (`integer` 0-100 rating based on data completeness)
* `anomalyFlags` (`JSON/Array` tracking validation issues)
* `reviewStatus` (`'pending' | 'approved' | 'rejected'`)
* `lockedForAudit` (`boolean` locks row preventing all subsequent mutations)

### 6. AuditLog (Analytical adjustments ledger)
Maintains historical changelogs. Includes details on who modified a record, timestamps, and serialized JSON old vs. new values.
* `id` (`string`, Primary Key)
* `entityType` (`'EmissionActivity' | 'UploadBatch'`)
* `entityId` (`string`)
* `action` (`'APPROVE' | 'REJECT' | 'EDIT' | 'LOCK'`)
* `oldValues` (`JSONField`)
* `newValues` (`JSONField`)
* `changedBy` (`string` email)
* `timestamp` (`timestamp`)

---

## Architectural Thesis Validation

1. **preserves Lineage**: Combining `rawRecordId` and `uploadBatchId` allows auditors to click a single row on the analytical review dashboard and trace its entire historical flow back to the original text line inside the original CSV.
2. **Confidence Scales**: High scores imply robust billing records. Low scores indicate estimates, blank strings, or defaulted values, highlighting where physical documentation is needed.
3. **Immutability Gating**: Once approved, activities switch to `lockedForAudit: true`. This prevents any subsequent edits unless an auditor invokes a compliance override, preserving audit reports.
