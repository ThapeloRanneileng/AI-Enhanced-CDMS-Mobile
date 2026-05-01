export type QcAlertDecision = 'suspect' | 'rejected' | 'accepted_with_warning' | 'needs_review';
export type QcAlertSeverity = 'low' | 'medium' | 'high' | 'critical';
export type QcAlertReviewStatus = 'new' | 'reviewed' | 'approved' | 'rejected' | 'escalated';

export interface QcAlert {
  id: string;
  stationId: string;
  stationName: string;
  elementId: number;
  elementName: string;
  observedAt: string;
  value?: number;
  unit?: string;
  decision: QcAlertDecision;
  severity: QcAlertSeverity;
  explanation: string;
  recommendedAction: string;
  modelName: string;
  confidence?: number;
  source: 'lms-ai-qc-review' | 'offline-cache';
  reviewStatus: QcAlertReviewStatus;
  reviewedAt?: string;
  createdAt: string;
}

export interface QcAlertCache {
  key: 'qc-alerts-cache';
  source: 'remote-api' | 'offline-cache';
  downloadedAt: string;
  alerts: QcAlert[];
}
