# Engineering Tradeoffs (TRADEOFFS.md)

Practical engineering means choosing how to deploy scarce developer hours. The following compromises were made to prioritize data modeling, review workflows, and system auditability:

---

## 1. Deferred Asynchronous Distributed Task Queues (Celery/Redis)
* **The Tradeoff**: Large raw file processing is executed synchronously inside Express route threads rather than spawning background distributed threads.
* **Why**: While production systems handling gigabyte-scale datasets mandate asynchronous handlers, our prototypes inspect rows under 100 lines. Building Redis connections and worker queues would increase deploy times and bootstrap complexity without adding functional value to the core ingestion review dashboard.

---

## 2. Standardized Emission Factors Over Sophisticated Environmental Engines
* **The Tradeoff**: Green House Gas (GHG) calculations are computed using reliable averages (e.g., 0.45 kg CO2e / kWh for grid electricity, 2.68 kg CO2e / liter for generator fuel, and cabin-class multipliers for flights) rather than connecting to dynamic climate indices (e.g., Climatiq, DEFRA).
* **Why**: Building a massive climate engine changes the scope. This assignment is an ESG data ingestion and review system, not a carbon calculator. Simple, clear calculations allow testing validation pipelines without third-party API dependencies.

---

## 3. Simplified Local User Sessions Over Enterprise SSO (OIDC/SAML/RBAC)
* **The Tradeoff**: Operator emails are specified as a simple text input box inside the upload configuration card, tracking changes in audit logs, rather than implementing complex Cognito, Auth0, or Keycloak SSO routing.
* **Why**: Multi-role SSO setups add configuration overhead and redirect vulnerabilities inside iframe preview containers. A clear text input safely establishes operator identity, keeping our focus on tracking adjustments and audit-locking states.
