import { authRequest } from '../auth/api'

export type VerificationDocumentType = 'national_id' | 'business_permit'
export type VerificationCase = {
  id: string
  status: string
  submitted_at: string | null
  finalized_at: string | null
  retention_until: string | null
  reviewer_note: string | null
  documents: Array<{
    id: string
    document_type: VerificationDocumentType
    status: string
    filename: string
    content_type: string
    size_bytes: number
    uploaded_at: string
  }>
}

export const getMyVerification = () => authRequest<VerificationCase>('/api/v1/verification/me')

export const uploadVerificationDocument = (type: VerificationDocumentType, file: File) => {
  const body = new FormData()
  body.append('document', file)
  return authRequest<VerificationCase['documents'][number]>(`/api/v1/verification/documents/${type}`, {
    method: 'POST',
    body,
  })
}

export const submitVerification = () => authRequest<VerificationCase>('/api/v1/verification/submit', { method: 'POST' })

export const listReviewCases = () => authRequest<{ items: VerificationCase[] }>('/api/v1/verification/reviewer/cases')

export type VerificationDecision = 'approved' | 'rejected' | 'needs_more_information' | 'suspended'

export const decideReviewCase = (caseId: string, decision: VerificationDecision, reason: string) =>
  authRequest<VerificationCase>(`/api/v1/verification/reviewer/cases/${caseId}/decision`, {
    method: 'POST',
    body: JSON.stringify({ decision, reason }),
  })
