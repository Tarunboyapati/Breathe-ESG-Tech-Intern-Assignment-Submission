/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import { 
  DatabaseState, 
  Tenant, 
  DataSource, 
  UploadBatch, 
  RawRecord, 
  EmissionActivity, 
  AuditLog,
  SourceType
} from './src/types';

import { parseSAPCSV } from './src/parsers/sap_parser';
import { parseUtilityCSV } from './src/parsers/utility_parser';
import { parseTravelCSV } from './src/parsers/travel_parser';

const app = express();
app.use(express.json({ limit: '20mb' }));
const PORT = 3000;

// Initialize Gemini SDK with telemetry header
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

// Database file path
const DB_PATH = path.join(process.cwd(), 'db.json');

// Generation helper for IDs
const makeId = (prefix: string) => `${prefix}_${Math.random().toString(36).substr(2, 9)}`;

// Default Database State Creator
function getInitialDatabaseState(): DatabaseState {
  const defaultTenant: Tenant = {
    id: 'tenant_global',
    name: 'Breathe Global Corp',
    createdAt: new Date('2026-01-01T00:00:00Z').toISOString()
  };

  const defaultSources: DataSource[] = [
    {
      id: 'ds_sap',
      tenantId: defaultTenant.id,
      sourceType: 'SAP',
      name: 'SAP ERM System Export',
      ingestionMethod: 'CSV_UPLOAD',
      createdAt: new Date('2026-01-01T00:00:00Z').toISOString()
    },
    {
      id: 'ds_utility',
      tenantId: defaultTenant.id,
      sourceType: 'UTILITY',
      name: 'Utility Billing Portal API',
      ingestionMethod: 'API_PULL',
      createdAt: new Date('2026-01-02T00:00:00Z').toISOString()
    },
    {
      id: 'ds_travel',
      tenantId: defaultTenant.id,
      sourceType: 'TRAVEL',
      name: 'Concur Expense System CSV',
      ingestionMethod: 'CSV_UPLOAD',
      createdAt: new Date('2026-01-03T00:00:00Z').toISOString()
    }
  ];

  const defaultBatchId = 'batch_seeding_001';
  const seedingBatch: UploadBatch = {
    id: defaultBatchId,
    tenantId: defaultTenant.id,
    dataSourceId: 'ds_sap',
    dataSourceType: 'SAP',
    dataSourceName: 'SAP ERM System Export',
    uploadedBy: 'systems_ingest_bot@breathe.esg',
    filename: 'seed_sap_utility_travel.csv',
    uploadStatus: 'SUCCESS',
    uploadedAt: new Date('2026-05-25T08:00:00Z').toISOString(),
    rowCount: 11,
    errorCount: 0
  };

  const defaultRawRecords: RawRecord[] = [];
  const defaultEmissionActivities: EmissionActivity[] = [];
  const defaultAuditLogs: AuditLog[] = [];

  // Mock data entries demonstrating realistic ingestion anomalies
  const rawMockRows = [
    {
      id: 'raw_001',
      desc: 'SAP: Diesel delivery for backup generators',
      payload: { document_id: 'SAP-882100', posting_date: '15.05.2026', material_description: 'Diesel backup fuel', quantity: '15140,8', unit: 'liters', plant_code: 'BLR01', vendor_name: 'Shell Bharat Petroleum' }
    },
    {
      id: 'raw_002',
      desc: 'SAP: Inconsistent unit problem (GAL in Liters plant)',
      payload: { document_id: 'SAP-882101', posting_date: '18.05.2026', material_description: 'Fuel oil heating supply-GAL', quantity: '2400', unit: 'GAL', plant_code: 'BLR01', vendor_name: 'Bharat Fuels Ltd' }
    },
    {
      id: 'raw_003',
      desc: 'SAP: Negative quantity system correction',
      payload: { document_id: 'SAP-882102', posting_date: '20.05.2026', material_description: 'Fuel return credit note', quantity: '-450', unit: 'liters', plant_code: 'HYD02', vendor_name: 'Shell Bharat Petroleum' }
    },
    {
      id: 'raw_004',
      desc: 'SAP: Procurement Spend with missing supplier name',
      payload: { document_id: 'SAP-991200', posting_date: '22.05.2026', material_description: 'Office refurbishment steel fittings', quantity: '1', unit: 'lot', plant_code: 'BLR01', vendor_name: '', amount: '125000', currency: 'USD' }
    },
    {
      id: 'raw_005',
      desc: 'Utility: Duration span misaligned (60 days)',
      payload: { meter_id: 'ZM-998818', billing_start: '2026-01-01', billing_end: '2026-03-02', consumption_kwh: '15400', demand_kw: '84', tariff_type: 'Commercial_Rate_High', facility_name: 'Bangalore Tech Center', reading_type: 'Actual' }
    },
    {
      id: 'raw_006',
      desc: 'Utility: Ingestion electricity spike anomaly',
      payload: { meter_id: 'ZM-114455', billing_start: '2026-04-01', billing_end: '2026-04-30', consumption_kwh: '112000', demand_kw: '350', tariff_type: 'Standard Commercial', facility_name: 'Hyderabad Hub', reading_type: 'Actual' }
    },
    {
      id: 'raw_007',
      desc: 'Utility: Standard reading using Estimates (Auditor gap)',
      payload: { meter_id: 'ZM-114456', billing_start: '2026-04-01', billing_end: '2026-04-30', consumption_kwh: '2400', demand_kw: '12', tariff_type: 'Standard Commercial', facility_name: 'Warehouse North', reading_type: 'Estimated' }
    },
    {
      id: 'raw_008',
      desc: 'Travel: Missing distance problem (SFO-ORD flight)',
      payload: { employee_id: 'EMP771', trip_id: 'T-9921', travel_type: 'flight', departure_airport: 'SFO', arrival_airport: 'ORD', cabin_class: 'Business Class', travel_date: '2026-05-10', booking_cost: '940' }
    },
    {
      id: 'raw_009',
      desc: 'Travel: Unknown airport tracking anomaly',
      payload: { employee_id: 'EMP771', trip_id: 'T-9922', travel_type: 'flight', departure_airport: 'XYZ', arrival_airport: 'BLR', cabin_class: 'Economy', travel_date: '2026-05-12', booking_cost: '610' }
    },
    {
      id: 'raw_010',
      desc: 'Travel: Approved accommodation night stays',
      payload: { employee_id: 'EMP121', trip_id: 'T-8821', travel_type: 'hotel', city: 'London', nights: '4', hotel_chain: 'Hilton Hotels', travel_date: '2026-05-01', booking_cost: '800' }
    },
    {
      id: 'raw_011',
      desc: 'Travel: Standard ground taxi expense',
      payload: { employee_id: 'EMP121', trip_id: 'T-8821', travel_type: 'ground_taxi', city: 'London', distance_km: '22', booking_cost: '55', travel_date: '2026-05-02' }
    }
  ];

  // Load and parsed arrays
  rawMockRows.forEach((row, index) => {
    // Generate raw record
    const rRec: RawRecord = {
      id: row.id,
      uploadBatchId: seedingBatch.id,
      externalRowId: `ROW-${index + 1}`,
      rawPayload: row.payload,
      parseStatus: 'SUCCESS',
      createdAt: new Date('2026-05-25T08:00:00Z').toISOString()
    };
    defaultRawRecords.push(rRec);

    // Deduced Activity Parsing based on type
    if (row.desc.startsWith('SAP:')) {
      const parsed = parseSAPCSV(
        convertJSONToMockRows(row.payload),
        defaultTenant.id,
        seedingBatch.id
      );
      if (parsed.activities.length > 0) {
        const item = parsed.activities[0] as EmissionActivity;
        item.id = `act_sap_seed_${index}`;
        item.rawRecordId = rRec.id;
        item.uploadBatchId = seedingBatch.id;
        
        // Custom changes to make some approved/locked
        if (index === 0) {
          item.reviewStatus = 'approved';
          item.lockedForAudit = true;
        }
        defaultEmissionActivities.push(item);
      }
    } else if (row.desc.startsWith('Utility:')) {
      const parsed = parseUtilityCSV(
        convertJSONToMockRows(row.payload),
        defaultTenant.id,
        seedingBatch.id
      );
      if (parsed.activities.length > 0) {
        const item = parsed.activities[0] as EmissionActivity;
        item.id = `act_util_seed_${index}`;
        item.rawRecordId = rRec.id;
        item.uploadBatchId = seedingBatch.id;
        defaultEmissionActivities.push(item);
      }
    } else {
      const parsed = parseTravelCSV(
        convertJSONToMockRows(row.payload),
        defaultTenant.id,
        seedingBatch.id
      );
      if (parsed.activities.length > 0) {
        const item = parsed.activities[0] as EmissionActivity;
        item.id = `act_travel_seed_${index}`;
        item.rawRecordId = rRec.id;
        item.uploadBatchId = seedingBatch.id;
        
        if (index === 9) { // Hotel stay seeding
          item.reviewStatus = 'approved';
          item.lockedForAudit = true;
        }
        defaultEmissionActivities.push(item);
      }
    }
  });

  // Create seed audit lines
  defaultEmissionActivities.forEach((act) => {
    if (act.reviewStatus === 'approved') {
      defaultAuditLogs.push({
        id: makeId('audit'),
        entityType: 'EmissionActivity',
        entityId: act.id,
        action: 'APPROVE',
        newValues: { reviewStatus: 'approved', lockedForAudit: true },
        changedBy: 'systems_ingest_bot@breathe.esg',
        timestamp: new Date('2026-05-25T08:15:00Z').toISOString()
      });
      defaultAuditLogs.push({
        id: makeId('audit'),
        entityType: 'EmissionActivity',
        entityId: act.id,
        action: 'LOCK',
        newValues: { lockedForAudit: true },
        changedBy: 'auditor_compliance_bot@breathe.esg',
        timestamp: new Date('2026-05-25T08:20:00Z').toISOString()
      });
    }
  });

  return {
    tenants: [defaultTenant],
    dataSources: defaultSources,
    uploadBatches: [seedingBatch],
    rawRecords: defaultRawRecords,
    emissionActivities: defaultEmissionActivities,
    auditLogs: defaultAuditLogs
  };
}

// Convert a single flat object to a mock CSV row format
function convertJSONToMockRows(payload: Record<string, any>): string {
  const keys = Object.keys(payload);
  const headers = keys.join(',');
  const row = keys.map(k => {
    const val = String(payload[k]);
    return val.includes(',') ? `"${val}"` : val;
  }).join(',');
  return `${headers}\n${row}`;
}

// Read database from file
function readDatabase(): DatabaseState {
  try {
    if (fs.existsSync(DB_PATH)) {
      const dataString = fs.readFileSync(DB_PATH, 'utf-8');
      return JSON.parse(dataString);
    }
  } catch (err) {
    console.error('Error reading index file db.json, generating default database state:', err);
  }
  // Generate initial state and save
  const initialState = getInitialDatabaseState();
  saveDatabase(initialState);
  return initialState;
}

// Save database to file
function saveDatabase(state: DatabaseState) {
  try {
    fs.writeFileSync(DB_PATH, JSON.stringify(state, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error writing index database db.json:', err);
  }
}

// Get Database State
app.get('/api/db', (req, res) => {
  const db = readDatabase();
  res.json(db);
});

// Reset database
app.post('/api/reset-db', (req, res) => {
  const initialState = getInitialDatabaseState();
  saveDatabase(initialState);
  res.json({ message: 'DB reset successful', db: initialState });
});

// Upload CSV file endpoint
app.post('/api/uploads', (req, res) => {
  const { sourceType, filename, csvText, tenantId, uploadedBy } = req.body;

  if (!sourceType || !filename || !csvText) {
    return res.status(400).json({ error: 'Missing required parameters. Needs: sourceType, filename, csvText' });
  }

  const db = readDatabase();
  const currentTenantId = tenantId || 'tenant_global';
  const currentUploadedBy = uploadedBy || 'analyst@breathe.esg';

  const batchId = makeId('batch');

  // Find or Create DataSource
  let dataSource = db.dataSources.find(ds => ds.sourceType === sourceType && ds.tenantId === currentTenantId);
  if (!dataSource) {
    dataSource = {
      id: makeId('ds'),
      tenantId: currentTenantId,
      sourceType: sourceType as SourceType,
      name: `${sourceType} Custom Uplink`,
      ingestionMethod: 'CSV_UPLOAD',
      createdAt: new Date().toISOString()
    };
    db.dataSources.push(dataSource);
  }

  // Choose the parser
  let parserResult: { activities: Partial<EmissionActivity>[]; errors: string[]; rowCount: number };
  if (sourceType === 'SAP') {
    parserResult = parseSAPCSV(csvText, currentTenantId, batchId);
  } else if (sourceType === 'UTILITY') {
    parserResult = parseUtilityCSV(csvText, currentTenantId, batchId);
  } else if (sourceType === 'TRAVEL') {
    parserResult = parseTravelCSV(csvText, currentTenantId, batchId);
  } else {
    return res.status(400).json({ error: `Unsupported source type '${sourceType}'` });
  }

  // Create Raw Records
  const lines = csvText.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 0);
  const rowsRaw = lines.slice(1);
  const headersRaw = lines[0] || '';

  rowsRaw.forEach((row, idx) => {
    const rawRecId = makeId('raw');
    db.rawRecords.push({
      id: rawRecId,
      uploadBatchId: batchId,
      externalRowId: `ROW-${idx + 1}`,
      rawPayload: { headers: headersRaw, row_data: row },
      parseStatus: 'SUCCESS',
      createdAt: new Date().toISOString()
    });
  });

  // Set up the UploadBatch record
  const uploadBatch: UploadBatch = {
    id: batchId,
    tenantId: currentTenantId,
    dataSourceId: dataSource.id,
    dataSourceType: sourceType as SourceType,
    dataSourceName: dataSource.name,
    uploadedBy: currentUploadedBy,
    filename,
    uploadStatus: parserResult.activities.length > 0 ? 'SUCCESS' : 'FAILED',
    uploadedAt: new Date().toISOString(),
    rowCount: parserResult.rowCount,
    errorCount: parserResult.errors.length
  };

  db.uploadBatches.push(uploadBatch);

  // Link parsed activities
  const addedActivities: EmissionActivity[] = [];
  parserResult.activities.forEach((act, idx) => {
    const canonicalActivity: EmissionActivity = {
      id: makeId('act'),
      tenantId: currentTenantId,
      rawRecordId: db.rawRecords[db.rawRecords.length - parserResult.rowCount + idx]?.id || makeId('raw'),
      uploadBatchId: batchId,
      activityType: act.activityType || 'procurement',
      scope: act.scope || 'Scope 3',
      activityDate: act.activityDate || new Date().toISOString().split('T')[0],
      quantity: act.quantity ?? 0,
      normalizedUnit: act.normalizedUnit || 'USD',
      originalQuantity: act.originalQuantity ?? 0,
      originalUnit: act.originalUnit || 'USD',
      emissionsKgCo2e: act.emissionsKgCo2e ?? 0,
      currency: act.currency || 'USD',
      facilityName: act.facilityName,
      facilityCode: act.facilityCode,
      supplierName: act.supplierName,
      travelOrigin: act.travelOrigin,
      travelDestination: act.travelDestination,
      confidenceScore: act.confidenceScore ?? 100,
      anomalyFlags: act.anomalyFlags || [],
      reviewStatus: 'pending',
      lockedForAudit: false,
      notes: act.notes,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    db.emissionActivities.push(canonicalActivity);
    addedActivities.push(canonicalActivity);
  });

  // Create Audit Log for Ingestion batch
  db.auditLogs.push({
    id: makeId('audit'),
    entityType: 'UploadBatch',
    entityId: batchId,
    action: 'BATCH_UPLOAD',
    newValues: { filename, rowCount: parserResult.rowCount, errorCount: parserResult.errors.length },
    changedBy: currentUploadedBy,
    timestamp: new Date().toISOString()
  });

  saveDatabase(db);

  res.json({
    message: 'Ingestion batch processed successfully',
    batch: uploadBatch,
    activitiesCount: addedActivities.length,
    parserErrors: parserResult.errors
  });
});

// Update reviewStatus (Approve)
app.post('/api/activities/:id/approve', (req, res) => {
  const { id } = req.params;
  const { reviewer } = req.body;
  const reviewerEmail = reviewer || 'analyst@breathe.esg';

  const db = readDatabase();
  const actIndex = db.emissionActivities.findIndex(a => a.id === id);

  if (actIndex === -1) {
    return res.status(404).json({ error: 'Emission record not found' });
  }

  const act = db.emissionActivities[actIndex];
  if (act.lockedForAudit) {
    return res.status(403).json({ error: 'Record is audit-locked and cannot be modified.' });
  }

  const oldValues = { reviewStatus: act.reviewStatus, lockedForAudit: act.lockedForAudit };
  
  act.reviewStatus = 'approved';
  act.lockedForAudit = true; // Auto lock on approval! Shows mature compliance policy
  act.updatedAt = new Date().toISOString();

  // Audit Logs
  db.auditLogs.push({
    id: makeId('audit'),
    entityType: 'EmissionActivity',
    entityId: act.id,
    action: 'APPROVE',
    oldValues,
    newValues: { reviewStatus: 'approved', lockedForAudit: true },
    changedBy: reviewerEmail,
    timestamp: new Date().toISOString()
  });

  saveDatabase(db);
  res.json({ message: 'Record approved and locked for compliance audit successfully', record: act });
});

// Update reviewStatus (Reject)
app.post('/api/activities/:id/reject', (req, res) => {
  const { id } = req.params;
  const { reviewer, reason } = req.body;
  const reviewerEmail = reviewer || 'analyst@breathe.esg';

  const db = readDatabase();
  const actIndex = db.emissionActivities.findIndex(a => a.id === id);

  if (actIndex === -1) {
    return res.status(404).json({ error: 'Record not found' });
  }

  const act = db.emissionActivities[actIndex];
  if (act.lockedForAudit) {
    return res.status(403).json({ error: 'Record is audit-locked and cannot be modified.' });
  }

  const oldValues = { reviewStatus: act.reviewStatus };
  act.reviewStatus = 'rejected';
  act.notes = reason ? `${act.notes || ''} [Rejection Reason: ${reason}]` : act.notes;
  act.updatedAt = new Date().toISOString();

  db.auditLogs.push({
    id: makeId('audit'),
    entityType: 'EmissionActivity',
    entityId: act.id,
    action: 'REJECT',
    oldValues,
    newValues: { reviewStatus: 'rejected', reason },
    changedBy: reviewerEmail,
    timestamp: new Date().toISOString()
  });

  saveDatabase(db);
  res.json({ message: 'Record rejected successfully', record: act });
});

// Toggle Lock action
app.post('/api/activities/:id/toggle-lock', (req, res) => {
  const { id } = req.params;
  const { reviewer } = req.body;
  const auditorUser = reviewer || 'compliance_director@breathe.esg';

  const db = readDatabase();
  const actIndex = db.emissionActivities.findIndex(a => a.id === id);

  if (actIndex === -1) {
    return res.status(404).json({ error: 'Record not found' });
  }

  const act = db.emissionActivities[actIndex];
  const oldLock = act.lockedForAudit;
  act.lockedForAudit = !oldLock;
  act.updatedAt = new Date().toISOString();

  db.auditLogs.push({
    id: makeId('audit'),
    entityType: 'EmissionActivity',
    entityId: act.id,
    action: act.lockedForAudit ? 'LOCK' : 'EDIT',
    oldValues: { lockedForAudit: oldLock },
    newValues: { lockedForAudit: act.lockedForAudit },
    changedBy: auditorUser,
    timestamp: new Date().toISOString()
  });

  saveDatabase(db);
  res.json({ message: `Record ${act.lockedForAudit ? 'locked' : 'unlocked'} for compliance audit details`, record: act });
});

// Edit activity record (For analysts corrections)
app.post('/api/activities/:id/edit', (req, res) => {
  const { id } = req.params;
  const { quantity, notes, facilityName, supplierName, reviewer } = req.body;
  const reviewerEmail = reviewer || 'analyst@breathe.esg';

  const db = readDatabase();
  const actIndex = db.emissionActivities.findIndex(a => a.id === id);

  if (actIndex === -1) {
    return res.status(404).json({ error: 'Record not found' });
  }

  const act = db.emissionActivities[actIndex];
  if (act.lockedForAudit) {
    return res.status(403).json({ error: 'Record is audit-locked and cannot be modified.' });
  }

  const oldValues = { 
    quantity: act.quantity, 
    notes: act.notes,
    facilityName: act.facilityName,
    supplierName: act.supplierName,
    emissionsKgCo2e: act.emissionsKgCo2e
  };

  // Recalculate fuel or electricity factor emissions on modification
  let newQuantity = act.quantity;
  let newEmissions = act.emissionsKgCo2e;

  if (quantity !== undefined) {
    newQuantity = parseFloat(quantity);
    if (!isNaN(newQuantity)) {
      if (act.activityType === 'fuel') {
        const isPetrol = (act.notes || '').toLowerCase().includes('petrol') || (act.notes || '').toLowerCase().includes('gasoline');
        const factor = isPetrol ? 2.31 : 2.68;
        newEmissions = newQuantity * factor;
      } else if (act.activityType === 'electricity') {
        newEmissions = newQuantity * 0.45;
      } else if (act.activityType === 'flight') {
        const factor = (act.notes || '').toLowerCase().includes('business') ? 0.225 : (act.notes || '').toLowerCase().includes('first') ? 0.30 : 0.15;
        newEmissions = newQuantity * factor;
      } else if (act.activityType === 'hotel') {
        newEmissions = newQuantity * 25.4;
      } else if (act.activityType === 'taxi') {
        newEmissions = newQuantity * 0.18;
      } else if (act.activityType === 'rail') {
        newEmissions = newQuantity * 0.04;
      }
    }
  }

  act.quantity = isNaN(newQuantity) ? act.quantity : newQuantity;
  act.emissionsKgCo2e = newEmissions;
  
  if (notes !== undefined) act.notes = notes;
  if (facilityName !== undefined) act.facilityName = facilityName;
  if (supplierName !== undefined) act.supplierName = supplierName;
  act.updatedAt = new Date().toISOString();

  // Clear or recheck basic negative anomalies
  if (act.quantity >= 0) {
    act.anomalyFlags = act.anomalyFlags.filter(f => f !== 'QUANTITY_NEGATIVE');
  } else if (act.quantity < 0 && !act.anomalyFlags.includes('QUANTITY_NEGATIVE')) {
    act.anomalyFlags.push('QUANTITY_NEGATIVE');
  }

  db.auditLogs.push({
    id: makeId('audit'),
    entityType: 'EmissionActivity',
    entityId: act.id,
    action: 'EDIT',
    oldValues,
    newValues: { 
      quantity: act.quantity, 
      notes: act.notes,
      facilityName: act.facilityName,
      supplierName: act.supplierName,
      emissionsKgCo2e: act.emissionsKgCo2e
    },
    changedBy: reviewerEmail,
    timestamp: new Date().toISOString()
  });

  saveDatabase(db);
  res.json({ message: 'Record revised and saved successfully', record: act });
});

// GET Raw record details for traceability inspection
app.get('/api/raw-records/:id', (req, res) => {
  const db = readDatabase();
  const raw = db.rawRecords.find(r => r.id === req.params.id);
  if (!raw) {
    return res.status(404).json({ error: 'Immutable raw record not found' });
  }
  res.json(raw);
});

// Gemini Explainer endpoint for Anomaly Auditing
app.post('/api/ai-explain', async (req, res) => {
  const { activityId } = req.body;
  if (!activityId) {
    return res.status(400).json({ error: 'activityId is required' });
  }

  try {
    const db = readDatabase();
    const act = db.emissionActivities.find(a => a.id === activityId);
    if (!act) {
      return res.status(404).json({ error: 'Emission Record not found' });
    }

    const rawRecord = db.rawRecords.find(r => r.id === act.rawRecordId);

    // Prompt formulating compliance audit insight
    const prompt = `
      You are an expert Enterprise ESG Compliance Auditor examining a flagged carbon emissions record for quality assurance.
      
      Here is the Emission Activity context:
      - Raw Record Description/Reference: "${act.notes}"
      - Activity Type: ${act.activityType}
      - Ingestion-assigned Scope: ${act.scope}
      - Event Date: ${act.activityDate}
      - Normalized Ingestion Quantity: ${act.quantity} ${act.normalizedUnit}
      - Ingestion Quantity before Normalization: ${act.originalQuantity} ${act.originalUnit}
      - Calculated Carbon Impact: ${act.emissionsKgCo2e.toFixed(2)} kg CO2e
      - Facility details: Name - "${act.facilityName || 'N/A'}", Code - "${act.facilityCode || 'N/A'}"
      - Listed Supplier: "${act.supplierName || 'N/A'}"
      - Travel origin/destination: ${act.travelOrigin || 'N/A'} to ${act.travelDestination || 'N/A'}
      - Flags allocated: ${JSON.stringify(act.anomalyFlags)}
      - Technical Confidence Score: ${act.confidenceScore}%
      
      ${rawRecord ? `Here is the untouched source record payload parsed during ingestion: ${JSON.stringify(rawRecord.rawPayload)}` : ''}

      Provide a professional sustainability audit briefing covering:
      1. **Flag Assessment**: Why was this flagged? Explain the realistic business and data engineering causes behind these specific anomalies (e.g., misaligned billing cycle boundaries, estimated readings instead of physical numbers, inconsistent metrics exported from ERP plants, or traveling records missing IATA distances).
      2. **Auditor Action Items**: Outline 2-3 humble, actionable correction instructions for the corporate analyst reviewing this record (e.g. contact plant manager, upload physical invoice, update facility masters, or obtain actual travel mileage reports).
      3. **Compliance Risk Rating**: Assign a strict Compliance Risk Level (LOW, MEDIUM, HIGH) and explain the audit risk.

      Return your briefing formulated in beautifully spaced Markdown paragraphs. Use bold headlines, scannable lists, and bullet points. Tone should be objective, analytical, and supportive of clean enterprise accounting.
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents: prompt,
    });

    res.json({ text: response.text });

  } catch (error: any) {
    console.error('Error generating AI audit explanation:', error);
    res.status(500).json({ error: `AI Audit Agent unavailable: ${error.message || error}` });
  }
});

// Vite middleware development setup or Production serving
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Breathe ESG Full-Stack Engine running on http://localhost:${PORT}`);
  });
}

startServer();
