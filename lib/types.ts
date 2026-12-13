export type CaseStatus = 'Investigating' | 'Confirmed' | 'Debunked' | 'All-clear' | 'Closed'
export type EvidenceType = 'text' | 'image' | 'video' | 'audio'
export type RelationType = 'supports' | 'contradicts' | 'related'
export type Authenticity = 'verified' | 'suspicious' | 'unknown'
export type TipCategory = 'Rumor' | 'Scam' | 'Safety' | 'Suspicious' | 'Other'
export type UserRole = 'Detective' | 'Admin'
export type SemanticRole = 'Originator' | 'Amplifier' | 'Mutator' | 'Unwitting Sharer'

export interface Case {
  id: string
  codename: string
  location: string
  status: CaseStatus
  lastUpdated: string
  position: { x: number; y: number }
  hasHeat: boolean
  summary: string
  evidenceCount: number
  storyText: string
}

export interface Evidence {
  id: string
  caseId: string
  type: EvidenceType
  title: string
  contentUrl?: string
  authenticity: Authenticity
  extractedEntities: string[]
  extractedLocations: string[]
  keyPoints: string[]
  source: 'Public Tip' | 'Investigator'
  timestamp: string
  reviewed: boolean
  notes: string[]
  videoExtract?: {
    transcript: string
    keyMoments: { time: string; description: string }[]
    duration: string
  }
  authenticitySignals?: string[]
  semanticRole?: SemanticRole
  roleConfidence?: number
  confidence?: number  // 0-1 score, 1.0 when reviewed by officer
}

export interface CaseConnection {
  fromId: string
  toId: string
}

export interface EvidenceConnection {
  fromId: string
  toId: string
  relation: RelationType
  confidence?: number
  metadata?: {
    temporal_score?: number
    geo_score?: number
    semantic_score?: number
  }
}

export interface Tip {
  id: string
  type: EvidenceType
  category: TipCategory
  location: string
  content: string
  anonymous: boolean
  name?: string
  email?: string
  timestamp: string
  referenceCode: string
}

export interface InferenceResult {
  evidence_id: string
  summary?: {
    total_connections: number
    avg_confidence: number
    strongest_connection: string | null
    connection_types: Record<string, number>
  }
  inferences: Array<{
    type: string
    target_id: string
    target_title: string
    confidence: number
    reasoning: string
    components: {
      temporal_score: number
      geo_score: number
      semantic_score: number
    }
  }>
  ai_analysis?: {
    claims_extracted?: Array<{
      text: string
      confidence: number
      entities: string[]
    }>
    fact_check_results?: Array<{
      claim: string
      rating: string
      source: string
    }>
    urgency_score?: number
    misinformation_flags?: string[]
  }
}

export interface PrioritizedEvidence {
  id: string
  title: string
  priority_score: number
  reasoning: string
  recommended_action: string
  data: any
}

export interface ForensicAnalysis {
  scanId: string
  fileName: string
  fileType: 'image' | 'video' | 'audio'
  timestamp: string
  metrics: {
    authenticityScore: number
    manipulationProbability: number
    qualityScore: number
    deepfakeProbability: number
    mlAccuracy: number
  }
  predictions: Array<{
    label: string
    confidence: number
    description: string
  }>
  metadata: {
    dimensions?: string
    duration?: string
    fileSize: string
    format: string
    status?: 'success' | 'fallback' | 'unknown'
  }
  findings: string[]
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: string
  sources?: string[]
  isStreaming?: boolean
}
