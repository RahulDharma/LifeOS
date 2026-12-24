import type {
  ActivityType,
  AIChatResponse,
  AIModelInfo,
  AIProviderInfo,
  AuthMeResponse,
  AutomationApprovalRecord,
  AutomationExecutionRecord,
  BIAnalyzeResponse,
  BriefingLength,
  BriefingPreferences,
  Business,
  BusinessActivityItem,
  BusinessSummary,
  ExecutiveBriefingResponse,
  CalendarAIScheduleResponse,
  CalendarApprovalResponse,
  CalendarEventDetailResponse,
  CalendarEventListResponse,
  CommunicationAnalyzeResponse,
  CommunicationBriefingResponse,
  CommunicationListResponse,
  MeetingAnalysisResponse,
  MeetingHistoryItem,
  MeetingPrepResponse,
  UnifiedCommunicationDetail,
  UpcomingMeetingCard,
  WorkflowTemplateInfo,
  ConversationDetailResponse,
  ConversationSummary,
  CustomerDetail,
  CustomerInsights,
  CustomerInteractionItem,
  CustomerStatus,
  CustomerSummary,
  DashboardOverviewResponse,
  DriveAnalyzeResponse,
  DriveFileContentResponse,
  DriveFileDetailResponse,
  DriveFileListResponse,
  GmailDraftResponse,
  GmailMessageDetailResponse,
  GmailMessageListResponse,
  GmailSendApprovalResponse,
  GoogleConnectionStatusResponse,
  GoogleContactDetailResponse,
  GoogleContactListResponse,
  GoogleConnectResponse,
  HealthResponse,
  OrchestratorRunResponse,
  ReminderItem,
  ReminderStatus,
  ResearchCategory,
  ResearchReportResponse,
  SearchResponse,
  TaskItem,
  TaskPriority,
  TokenResponse,
} from '../types/lifeos'

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api'

const ACCESS_TOKEN_KEY = 'lifeos_access_token'
const REFRESH_TOKEN_KEY = 'lifeos_refresh_token'
const ACTIVE_BUSINESS_KEY = 'lifeos_active_business_id'

let sessionExpiredHandler: (() => void) | null = null

export function setSessionExpiredHandler(handler: (() => void) | null) {
  sessionExpiredHandler = handler
}

export function getStoredTokens() {
  return {
    accessToken: localStorage.getItem(ACCESS_TOKEN_KEY),
    refreshToken: localStorage.getItem(REFRESH_TOKEN_KEY),
  }
}

export function storeTokens(accessToken: string, refreshToken: string) {
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken)
  localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken)
}

export function clearSessionStorage() {
  localStorage.removeItem(ACCESS_TOKEN_KEY)
  localStorage.removeItem(REFRESH_TOKEN_KEY)
  localStorage.removeItem(ACTIVE_BUSINESS_KEY)
}

export function getStoredBusinessId(): string | null {
  return localStorage.getItem(ACTIVE_BUSINESS_KEY)
}

export function setStoredBusinessId(businessId: string) {
  localStorage.setItem(ACTIVE_BUSINESS_KEY, businessId)
}

async function tryRefreshTokens(): Promise<string | null> {
  const { refreshToken } = getStoredTokens()
  if (!refreshToken) return null

  const response = await fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken }),
  })

  if (!response.ok) {
    clearSessionStorage()
    return null
  }

  const data = (await response.json()) as TokenResponse
  storeTokens(data.access_token, data.refresh_token)
  return data.access_token
}

async function fetchJson<T>(
  path: string,
  init?: RequestInit,
  options: { auth?: boolean; retryOn401?: boolean } = { auth: true, retryOn401: true },
): Promise<T> {
  const { accessToken } = getStoredTokens()
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  }

  if (options.auth !== false && accessToken) {
    headers.Authorization = `Bearer ${accessToken}`
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
  })

  if (response.status === 401 && options.auth !== false && options.retryOn401 !== false) {
    const newAccessToken = await tryRefreshTokens()
    if (newAccessToken) {
      return fetchJson<T>(path, init, { auth: true, retryOn401: false })
    }
    clearSessionStorage()
    sessionExpiredHandler?.()
  }

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`
    try {
      const errBody = (await response.json()) as { detail?: string }
      if (errBody?.detail) message = errBody.detail
    } catch {
      const text = await response.text().catch(() => '')
      if (text) message = text
    }
    throw new Error(message)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return response.json() as Promise<T>
}

export function getHealth(): Promise<HealthResponse> {
  return fetchJson<HealthResponse>('/health', undefined, { auth: false, retryOn401: false })
}

export async function login(email: string, password: string): Promise<TokenResponse> {
  const data = await fetchJson<TokenResponse>(
    '/auth/login',
    {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    },
    { auth: false, retryOn401: false },
  )
  storeTokens(data.access_token, data.refresh_token)
  if (data.businesses[0]?.id) {
    setStoredBusinessId(data.businesses[0].id)
  }
  return data
}

export async function register(payload: {
  email: string
  full_name: string
  password: string
  business_name: string
}): Promise<TokenResponse> {
  const data = await fetchJson<TokenResponse>(
    '/auth/register',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    { auth: false, retryOn401: false },
  )
  storeTokens(data.access_token, data.refresh_token)
  if (data.businesses[0]?.id) {
    setStoredBusinessId(data.businesses[0].id)
  }
  return data
}

export function getMe(): Promise<AuthMeResponse> {
  return fetchJson<AuthMeResponse>('/auth/me')
}

export function listBusinesses(): Promise<Business[]> {
  return fetchJson<Business[]>('/businesses')
}

export function createBusiness(payload: {
  name: string
  industry?: string
}): Promise<Business> {
  return fetchJson<Business>('/businesses', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function getDashboardOverview(businessId?: string | null): Promise<DashboardOverviewResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<DashboardOverviewResponse>(`/dashboard/overview${query}`)
}

export function listTasks(
  params: { status?: 'all' | 'pending' | 'completed' | 'overdue'; q?: string; sort_by?: 'priority' | 'due_date' | 'created' } = {},
  businessId?: string | null,
): Promise<TaskItem[]> {
  const qs = new URLSearchParams()
  if (businessId) qs.set('business_id', businessId)
  if (params.status) qs.set('status', params.status)
  if (params.q && params.q.trim()) qs.set('q', params.q.trim())
  if (params.sort_by) qs.set('sort_by', params.sort_by)
  const query = qs.toString() ? `?${qs.toString()}` : ''
  return fetchJson<TaskItem[]>(`/dashboard/tasks${query}`)
}

export function toggleTask(
  taskId: string,
  completed: boolean,
  businessId?: string | null,
): Promise<TaskItem> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<TaskItem>(`/dashboard/tasks/${taskId}${query}`, {
    method: 'PATCH',
    body: JSON.stringify({ completed }),
  })
}

export function createTask(
  payload: {
    title: string
    description?: string | null
    priority: TaskPriority
    due_label?: string
    due_at?: string | null
    category?: string
  },
  businessId?: string | null,
): Promise<TaskItem> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<TaskItem>(`/dashboard/tasks${query}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateTask(
  taskId: string,
  payload: {
    title?: string
    description?: string | null
    priority?: TaskPriority
    due_label?: string
    due_at?: string | null
    clear_due_at?: boolean
    category?: string
    completed?: boolean
  },
  businessId?: string | null,
): Promise<TaskItem> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<TaskItem>(`/dashboard/tasks/${taskId}${query}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function deleteTask(taskId: string, businessId?: string | null): Promise<void> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<void>(`/dashboard/tasks/${taskId}${query}`, {
    method: 'DELETE',
  })
}

export function listReminders(
  statusFilter: 'all' | 'upcoming' | 'due' | 'completed' | 'dismissed' = 'all',
  businessId?: string | null,
): Promise<ReminderItem[]> {
  const qs = new URLSearchParams()
  if (businessId) qs.set('business_id', businessId)
  if (statusFilter !== 'all') qs.set('status', statusFilter)
  const query = qs.toString() ? `?${qs.toString()}` : ''
  return fetchJson<ReminderItem[]>(`/dashboard/reminders${query}`)
}

export function createReminder(
  payload: { title: string; remind_at: string; task_id?: string | null },
  businessId?: string | null,
): Promise<ReminderItem> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<ReminderItem>(`/dashboard/reminders${query}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateReminder(
  reminderId: string,
  payload: {
    title?: string
    remind_at?: string
    status?: ReminderStatus
    task_id?: string | null
  },
  businessId?: string | null,
): Promise<ReminderItem> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<ReminderItem>(`/dashboard/reminders/${reminderId}${query}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function deleteReminder(reminderId: string, businessId?: string | null): Promise<void> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<void>(`/dashboard/reminders/${reminderId}${query}`, {
    method: 'DELETE',
  })
}

// Phase 8 Step 3: CRM Customer Management endpoints

export function listCustomers(
  params: { q?: string; status?: 'all' | CustomerStatus; sort_by?: 'created' | 'name' } = {},
  businessId?: string | null,
): Promise<CustomerSummary[]> {
  const qs = new URLSearchParams()
  if (businessId) qs.set('business_id', businessId)
  if (params.q && params.q.trim()) qs.set('q', params.q.trim())
  if (params.status && params.status !== 'all') qs.set('status', params.status)
  if (params.sort_by) qs.set('sort_by', params.sort_by)
  const query = qs.toString() ? `?${qs.toString()}` : ''
  return fetchJson<CustomerSummary[]>(`/customers${query}`)
}

export function createCustomer(
  payload: {
    name: string
    email?: string | null
    phone?: string | null
    company?: string
    stage?: string
    status?: CustomerStatus
    notes?: string | null
  },
  businessId?: string | null,
): Promise<CustomerSummary> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<CustomerSummary>(`/customers${query}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function getCustomerDetail(
  customerId: string,
  businessId?: string | null,
): Promise<CustomerDetail> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<CustomerDetail>(`/customers/${customerId}${query}`)
}

export function updateCustomer(
  customerId: string,
  payload: {
    name?: string
    email?: string | null
    clear_email?: boolean
    phone?: string | null
    company?: string
    stage?: string
    status?: CustomerStatus
    notes?: string | null
  },
  businessId?: string | null,
): Promise<CustomerSummary> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<CustomerSummary>(`/customers/${customerId}${query}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function deleteCustomer(customerId: string, businessId?: string | null): Promise<void> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<void>(`/customers/${customerId}${query}`, {
    method: 'DELETE',
  })
}

export function createCustomerInteraction(
  customerId: string,
  payload: {
    channel: string
    summary: string
    next_step?: string | null
    occurred_at?: string | null
  },
  businessId?: string | null,
): Promise<CustomerInteractionItem> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<CustomerInteractionItem>(`/customers/${customerId}/interactions${query}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function getCustomerInsights(
  customerId: string,
  businessId?: string | null,
): Promise<CustomerInsights> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<CustomerInsights>(`/customers/${customerId}/insights${query}`, {
    method: 'POST',
  })
}

// Phase 8 Step 4: Business Intelligence & Financial Management endpoints

export function listBIActivities(
  params: {
    activity_type?: string
    category?: string
    q?: string
    start_date?: string
    end_date?: string
    sort_by?: 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'
  } = {},
  businessId?: string | null,
): Promise<BusinessActivityItem[]> {
  const qs = new URLSearchParams()
  if (businessId) qs.set('business_id', businessId)
  if (params.activity_type && params.activity_type !== 'all') qs.set('activity_type', params.activity_type)
  if (params.category && params.category !== 'all') qs.set('category', params.category)
  if (params.q && params.q.trim()) qs.set('q', params.q.trim())
  if (params.start_date) qs.set('start_date', params.start_date)
  if (params.end_date) qs.set('end_date', params.end_date)
  if (params.sort_by) qs.set('sort_by', params.sort_by)
  const query = qs.toString() ? `?${qs.toString()}` : ''
  return fetchJson<BusinessActivityItem[]>(`/bi/activities${query}`)
}

export function createBIActivity(
  payload: {
    activity_type: ActivityType
    title: string
    amount: number
    currency: string
    category: string
    notes?: string | null
    recorded_at?: string | null
  },
  businessId?: string | null,
): Promise<BusinessActivityItem> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<BusinessActivityItem>(`/bi/activities${query}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateBIActivity(
  activityId: string,
  payload: {
    activity_type?: ActivityType
    title?: string
    amount?: number
    currency?: string
    category?: string
    notes?: string | null
    recorded_at?: string | null
  },
  businessId?: string | null,
): Promise<BusinessActivityItem> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<BusinessActivityItem>(`/bi/activities/${activityId}${query}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function deleteBIActivity(activityId: string, businessId?: string | null): Promise<void> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<void>(`/bi/activities/${activityId}${query}`, {
    method: 'DELETE',
  })
}

export function getBISummary(
  params: { start_date?: string; end_date?: string } = {},
  businessId?: string | null,
): Promise<BusinessSummary> {
  const qs = new URLSearchParams()
  if (businessId) qs.set('business_id', businessId)
  if (params.start_date) qs.set('start_date', params.start_date)
  if (params.end_date) qs.set('end_date', params.end_date)
  const query = qs.toString() ? `?${qs.toString()}` : ''
  return fetchJson<BusinessSummary>(`/bi/summary${query}`)
}

export function analyzeBIQuestion(
  payload: { question: string; start_date?: string; end_date?: string },
  businessId?: string | null,
): Promise<BIAnalyzeResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<BIAnalyzeResponse>(`/bi/analyze${query}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

// Daily Executive Briefing & Voice Preferences

export function getExecutiveBriefing(
  length?: BriefingLength,
  businessId?: string | null,
): Promise<ExecutiveBriefingResponse> {
  const qs = new URLSearchParams()
  if (businessId) qs.set('business_id', businessId)
  if (length) qs.set('length', length)
  const query = qs.toString() ? `?${qs.toString()}` : ''
  return fetchJson<ExecutiveBriefingResponse>(`/dashboard/briefing${query}`)
}

export function getBriefingPreferences(
  businessId?: string | null,
): Promise<BriefingPreferences> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<BriefingPreferences>(`/dashboard/briefing/preferences${query}`)
}

export function saveBriefingPreferences(
  payload: BriefingPreferences,
  businessId?: string | null,
): Promise<BriefingPreferences> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<BriefingPreferences>(`/dashboard/briefing/preferences${query}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

// Phase 3: Real AI Intelligence Engine endpoints

export function getAIProviders(): Promise<AIProviderInfo[]> {
  return fetchJson<AIProviderInfo[]>('/ai/providers')
}

export function getAIModels(provider?: string): Promise<AIModelInfo[]> {
  const query = provider ? `?provider=${encodeURIComponent(provider)}` : ''
  return fetchJson<AIModelInfo[]>(`/ai/models${query}`)
}

export function sendAIChat(
  payload: {
    message: string
    conversation_id?: string | null
    provider?: string | null
    model?: string | null
  },
  businessId?: string | null,
): Promise<AIChatResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<AIChatResponse>(`/ai/chat${query}`, {
    method: 'POST',
    body: JSON.stringify({
      message: payload.message,
      conversation_id: payload.conversation_id ?? null,
      provider: payload.provider ?? null,
      model: payload.model ?? null,
      stream: false,
    }),
  })
}

export function listConversations(businessId?: string | null): Promise<ConversationSummary[]> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<ConversationSummary[]>(`/ai/conversations${query}`)
}

export function getConversationDetail(
  conversationId: string,
  businessId?: string | null,
): Promise<ConversationDetailResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<ConversationDetailResponse>(`/ai/conversations/${conversationId}${query}`)
}

export function deleteConversation(
  conversationId: string,
  businessId?: string | null,
): Promise<void> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<void>(`/ai/conversations/${conversationId}${query}`, {
    method: 'DELETE',
  })
}

// Phase 4: LangGraph Orchestrator endpoints

export function runOrchestrator(
  payload: {
    message: string
    conversation_id?: string | null
    provider?: string | null
    model?: string | null
  },
  businessId?: string | null,
): Promise<OrchestratorRunResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<OrchestratorRunResponse>(`/orchestrator/run${query}`, {
    method: 'POST',
    body: JSON.stringify({
      message: payload.message,
      conversation_id: payload.conversation_id ?? null,
      provider: payload.provider ?? null,
      model: payload.model ?? null,
    }),
  })
}

// Phase 6: Google OAuth & Gmail API

export function getGoogleStatus(
  businessId?: string | null,
): Promise<GoogleConnectionStatusResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<GoogleConnectionStatusResponse>(`/integrations/google/status${query}`)
}

export function connectGoogleGmail(
  businessId?: string | null,
  includeSend = false,
): Promise<GoogleConnectResponse> {
  const sp = new URLSearchParams()
  if (businessId) sp.set('business_id', businessId)
  if (includeSend) sp.set('include_send', 'true')
  const qs = sp.toString()
  return fetchJson<GoogleConnectResponse>(`/integrations/google/connect${qs ? `?${qs}` : ''}`)
}

export function disconnectGoogleGmail(
  businessId?: string | null,
): Promise<GoogleConnectionStatusResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<GoogleConnectionStatusResponse>(`/integrations/google/disconnect${query}`, {
    method: 'DELETE',
  })
}

export function listGmailMessages(
  params: {
    max_results?: number
    page_token?: string | null
    q?: string
    unread_only?: boolean
  },
  businessId?: string | null,
): Promise<GmailMessageListResponse> {
  const sp = new URLSearchParams()
  if (businessId) sp.set('business_id', businessId)
  if (params.max_results) sp.set('max_results', String(params.max_results))
  if (params.page_token) sp.set('page_token', params.page_token)
  if (params.q) sp.set('q', params.q)
  if (params.unread_only) sp.set('unread_only', 'true')
  const qs = sp.toString()
  return fetchJson<GmailMessageListResponse>(`/integrations/gmail/messages${qs ? `?${qs}` : ''}`)
}

export function getGmailMessageDetail(
  messageId: string,
  businessId?: string | null,
): Promise<GmailMessageDetailResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<GmailMessageDetailResponse>(
    `/integrations/gmail/messages/${encodeURIComponent(messageId)}${query}`,
  )
}

export function draftGmailEmail(
  payload: {
    mode: 'compose' | 'reply' | 'reply_all' | 'improve' | 'summarize_thread'
    instruction?: string
    tone?: 'professional' | 'friendly' | 'concise'
    to?: string[]
    cc?: string[]
    bcc?: string[]
    subject?: string
    body?: string
    reply_to_message_id?: string | null
  },
  businessId?: string | null,
): Promise<GmailDraftResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<GmailDraftResponse>(`/integrations/gmail/draft${query}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function requestGmailSendApproval(
  payload: {
    to: string[]
    cc?: string[]
    bcc?: string[]
    subject: string
    body: string
    thread_id?: string | null
    in_reply_to?: string | null
    references?: string | null
  },
  businessId?: string | null,
): Promise<GmailSendApprovalResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<GmailSendApprovalResponse>(`/integrations/gmail/send/request${query}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function approveAndSendGmail(
  approvalId: string,
  payload: {
    to?: string[]
    cc?: string[]
    bcc?: string[]
    subject?: string
    body?: string
    draft_hash?: string
  },
  businessId?: string | null,
): Promise<GmailSendApprovalResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<GmailSendApprovalResponse>(
    `/integrations/gmail/send/approvals/${encodeURIComponent(approvalId)}/approve${query}`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
}

export function rejectGmailSendApproval(
  approvalId: string,
  businessId?: string | null,
): Promise<GmailSendApprovalResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<GmailSendApprovalResponse>(
    `/integrations/gmail/send/approvals/${encodeURIComponent(approvalId)}/reject${query}`,
    {
      method: 'POST',
    },
  )
}

// Phase 6 Step 2: Google Calendar API

export function getGoogleCalendarStatus(
  businessId?: string | null,
): Promise<GoogleConnectionStatusResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<GoogleConnectionStatusResponse>(`/integrations/google/calendar/status${query}`)
}

export function connectGoogleCalendar(
  businessId?: string | null,
  includeEvents = false,
): Promise<GoogleConnectResponse> {
  const sp = new URLSearchParams()
  if (businessId) sp.set('business_id', businessId)
  if (includeEvents) sp.set('include_events', 'true')
  const qs = sp.toString()
  return fetchJson<GoogleConnectResponse>(`/integrations/google/calendar/connect${qs ? `?${qs}` : ''}`)
}

export function disconnectGoogleCalendar(
  businessId?: string | null,
): Promise<GoogleConnectionStatusResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<GoogleConnectionStatusResponse>(
    `/integrations/google/calendar/disconnect${query}`,
    {
      method: 'DELETE',
    },
  )
}

export function listGoogleCalendarEvents(
  params: {
    today_only?: boolean
    time_min?: string
    time_max?: string
    max_results?: number
    page_token?: string | null
  },
  businessId?: string | null,
): Promise<CalendarEventListResponse> {
  const sp = new URLSearchParams()
  if (businessId) sp.set('business_id', businessId)
  if (params.today_only) sp.set('today_only', 'true')
  if (params.time_min) sp.set('time_min', params.time_min)
  if (params.time_max) sp.set('time_max', params.time_max)
  if (params.max_results) sp.set('max_results', String(params.max_results))
  if (params.page_token) sp.set('page_token', params.page_token)
  const qs = sp.toString()
  return fetchJson<CalendarEventListResponse>(
    `/integrations/google/calendar/events${qs ? `?${qs}` : ''}`,
  )
}

export function getGoogleCalendarEventDetail(
  eventId: string,
  businessId?: string | null,
): Promise<CalendarEventDetailResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<CalendarEventDetailResponse>(
    `/integrations/google/calendar/events/${encodeURIComponent(eventId)}${query}`,
  )
}

export function aiScheduleCalendar(
  payload: { instruction: string; time_zone?: string },
  businessId?: string | null,
): Promise<CalendarAIScheduleResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<CalendarAIScheduleResponse>(`/integrations/google/calendar/ai-schedule${query}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function requestCreateCalendarEvent(
  payload: {
    title: string
    description?: string
    start_time: string
    end_time: string
    time_zone?: string
    location?: string
    attendees?: string[]
    add_meeting_link?: boolean
    reminder_minutes?: number | null
  },
  businessId?: string | null,
): Promise<CalendarApprovalResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<CalendarApprovalResponse>(
    `/integrations/google/calendar/events/request-create${query}`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
}

export function requestUpdateCalendarEvent(
  eventId: string,
  payload: {
    title?: string
    description?: string
    start_time?: string
    end_time?: string
    time_zone?: string
    location?: string
    attendees?: string[]
    add_meeting_link?: boolean
  },
  businessId?: string | null,
): Promise<CalendarApprovalResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<CalendarApprovalResponse>(
    `/integrations/google/calendar/events/${encodeURIComponent(eventId)}/request-update${query}`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
}

export function requestCancelCalendarEvent(
  eventId: string,
  payload: { send_updates?: 'all' | 'externalOnly' | 'none'; reason?: string },
  businessId?: string | null,
): Promise<CalendarApprovalResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<CalendarApprovalResponse>(
    `/integrations/google/calendar/events/${encodeURIComponent(eventId)}/request-cancel${query}`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
}

export function approveCalendarAction(
  approvalId: string,
  actionHash: string,
  businessId?: string | null,
): Promise<CalendarApprovalResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<CalendarApprovalResponse>(
    `/integrations/google/calendar/approvals/${encodeURIComponent(approvalId)}/approve${query}`,
    {
      method: 'POST',
      body: JSON.stringify({ action_hash: actionHash }),
    },
  )
}

export function rejectCalendarAction(
  approvalId: string,
  businessId?: string | null,
): Promise<CalendarApprovalResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<CalendarApprovalResponse>(
    `/integrations/google/calendar/approvals/${encodeURIComponent(approvalId)}/reject${query}`,
    {
      method: 'POST',
    },
  )
}

// Phase 6 Step 7: Google Contacts API

export function getGoogleContactsStatus(
  businessId?: string | null,
): Promise<GoogleConnectionStatusResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<GoogleConnectionStatusResponse>(`/integrations/google/contacts/status${query}`)
}

export function connectGoogleContacts(businessId?: string | null): Promise<GoogleConnectResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<GoogleConnectResponse>(`/integrations/google/contacts/connect${query}`)
}

export function disconnectGoogleContacts(
  businessId?: string | null,
): Promise<GoogleConnectionStatusResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<GoogleConnectionStatusResponse>(
    `/integrations/google/contacts/disconnect${query}`,
    {
      method: 'DELETE',
    },
  )
}

export function listGoogleContacts(
  params: { page_size?: number; page_token?: string | null },
  businessId?: string | null,
): Promise<GoogleContactListResponse> {
  const sp = new URLSearchParams()
  if (businessId) sp.set('business_id', businessId)
  if (params.page_size) sp.set('page_size', String(params.page_size))
  if (params.page_token) sp.set('page_token', params.page_token)
  const qs = sp.toString()
  return fetchJson<GoogleContactListResponse>(`/integrations/google/contacts${qs ? `?${qs}` : ''}`)
}

export function searchGoogleContacts(
  query: string,
  businessId?: string | null,
): Promise<GoogleContactListResponse> {
  const sp = new URLSearchParams()
  if (businessId) sp.set('business_id', businessId)
  sp.set('q', query)
  return fetchJson<GoogleContactListResponse>(`/integrations/google/contacts/search?${sp.toString()}`)
}

export function getGoogleContactDetail(
  resourceName: string,
  businessId?: string | null,
): Promise<GoogleContactDetailResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  const encodedPath = resourceName
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/')
  return fetchJson<GoogleContactDetailResponse>(
    `/integrations/google/contacts/${encodedPath}${query}`,
  )
}

// Phase 7 Step 1: Unified Communication Inbox API

export function listCommunications(
  params: {
    tab?: 'all' | 'email' | 'customer'
    source?: string
    priority?: string
    unread_only?: boolean
    needs_reply?: boolean
    followup_due?: boolean
    overdue_only?: boolean
    q?: string
    sort_by?: 'timestamp' | 'priority'
    page?: number
    page_size?: number
  },
  businessId?: string | null,
): Promise<CommunicationListResponse> {
  const sp = new URLSearchParams()
  if (businessId) sp.set('business_id', businessId)
  if (params.tab) sp.set('tab', params.tab)
  if (params.source) sp.set('source', params.source)
  if (params.priority) sp.set('priority', params.priority)
  if (params.unread_only) sp.set('unread_only', 'true')
  if (params.needs_reply) sp.set('needs_reply', 'true')
  if (params.followup_due) sp.set('followup_due', 'true')
  if (params.overdue_only) sp.set('overdue_only', 'true')
  if (params.q) sp.set('q', params.q)
  if (params.sort_by) sp.set('sort_by', params.sort_by)
  if (params.page) sp.set('page', String(params.page))
  if (params.page_size) sp.set('page_size', String(params.page_size))
  return fetchJson<CommunicationListResponse>(`/communications?${sp.toString()}`)
}

export function prioritizeCommunications(
  businessId?: string | null,
): Promise<CommunicationListResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<CommunicationListResponse>(`/communications/prioritize${query}`, {
    method: 'POST',
  })
}

export function createTaskFromCommunication(
  communicationId: string,
  payload: { title?: string; due_label?: string; priority?: 'high' | 'medium' | 'low' },
  businessId?: string | null,
): Promise<{ task_id: string; title: string }> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<{ task_id: string; title: string }>(
    `/communications/${encodeURIComponent(communicationId)}/task${query}`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
}

export function createReminderFromCommunication(
  communicationId: string,
  payload: { title?: string },
  businessId?: string | null,
): Promise<{ reminder_id: string; title: string }> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<{ reminder_id: string; title: string }>(
    `/communications/${encodeURIComponent(communicationId)}/reminder${query}`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
}

export function draftFollowupFromCommunication(
  communicationId: string,
  payload: { tone?: 'professional' | 'friendly' | 'concise'; instruction?: string; mode?: 'reply' | 'compose' | 'improve'; body?: string },
  businessId?: string | null,
): Promise<GmailDraftResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<GmailDraftResponse>(
    `/communications/${encodeURIComponent(communicationId)}/followup-draft${query}`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
}

export function getCommunicationDetail(
  communicationId: string,
  businessId?: string | null,
): Promise<UnifiedCommunicationDetail> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<UnifiedCommunicationDetail>(
    `/communications/${encodeURIComponent(communicationId)}${query}`,
  )
}

export function analyzeCommunication(
  communicationId: string,
  businessId?: string | null,
): Promise<CommunicationAnalyzeResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<CommunicationAnalyzeResponse>(
    `/communications/${encodeURIComponent(communicationId)}/analyze${query}`,
    { method: 'POST' },
  )
}

export function getCommunicationsBriefing(
  businessId?: string | null,
): Promise<CommunicationBriefingResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<CommunicationBriefingResponse>(`/communications/briefing${query}`)
}

// Phase 7 Step 3: AI Meeting Intelligence API

export function listUpcomingMeetings(
  businessId?: string | null,
): Promise<UpcomingMeetingCard[]> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<UpcomingMeetingCard[]>(`/meetings/upcoming${query}`)
}

export function prepareMeeting(
  eventId: string,
  businessId?: string | null,
): Promise<MeetingPrepResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<MeetingPrepResponse>(`/meetings/${encodeURIComponent(eventId)}/prepare${query}`, {
    method: 'POST',
  })
}

export function analyzeMeetingTranscript(
  payload: { meeting_title: string; transcript_text: string; event_id?: string | null },
  businessId?: string | null,
): Promise<MeetingAnalysisResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<MeetingAnalysisResponse>(`/meetings/analyze${query}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function uploadMeetingTranscript(
  file: File,
  meetingTitle: string,
  businessId?: string | null,
): Promise<MeetingAnalysisResponse> {
  const { accessToken } = getStoredTokens()
  const formData = new FormData()
  formData.append('file', file)
  formData.append('meeting_title', meetingTitle || file.name)
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  const resp = await fetch(`${API_BASE}/meetings/analyze-upload${query}`, {
    method: 'POST',
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    body: formData,
  })
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}))
    throw new Error(err.detail || `Upload failed (${resp.status})`)
  }
  return resp.json() as Promise<MeetingAnalysisResponse>
}

export function listMeetingHistory(
  businessId?: string | null,
): Promise<MeetingHistoryItem[]> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<MeetingHistoryItem[]>(`/meetings/history${query}`)
}

export function getMeetingSummary(
  analysisId: string,
  businessId?: string | null,
): Promise<MeetingAnalysisResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<MeetingAnalysisResponse>(
    `/meetings/summaries/${encodeURIComponent(analysisId)}${query}`,
  )
}

export function createTaskFromMeetingAction(
  payload: {
    analysis_id?: string | null
    meeting_title: string
    title: string
    description?: string
    owner?: string | null
    due_label?: string
    priority?: 'high' | 'medium' | 'low'
  },
  businessId?: string | null,
): Promise<{ task_id: string; title: string }> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<{ task_id: string; title: string }>(`/meetings/action-items/task${query}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function draftMeetingFollowup(
  payload: {
    to?: string[]
    meeting_title: string
    summary: string
    decisions: string[]
    action_items: string[]
    unresolved_questions: string[]
    tone?: 'professional' | 'friendly' | 'concise'
  },
  businessId?: string | null,
): Promise<GmailDraftResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<GmailDraftResponse>(`/meetings/followup-draft${query}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

// Phase 7 Step 4: Intelligent Business Automation Engine API

export function listWorkflowTemplates(): Promise<WorkflowTemplateInfo[]> {
  return fetchJson<WorkflowTemplateInfo[]>('/automations/templates')
}

export function runAutomationWorkflow(
  payload: {
    instruction: string
    template_id?: string | null
    execution_mode?: 'sequential' | 'parallel'
    provider?: string | null
    model?: string | null
  },
  businessId?: string | null,
): Promise<OrchestratorRunResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<OrchestratorRunResponse>(`/automations/run${query}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function listAutomationExecutions(
  businessId?: string | null,
  limit = 15,
): Promise<AutomationExecutionRecord[]> {
  const sp = new URLSearchParams()
  if (businessId) sp.set('business_id', businessId)
  sp.set('limit', String(limit))
  return fetchJson<AutomationExecutionRecord[]>(`/automations/executions?${sp.toString()}`)
}

export function listAutomationApprovals(
  businessId?: string | null,
  limit = 20,
): Promise<AutomationApprovalRecord[]> {
  const sp = new URLSearchParams()
  if (businessId) sp.set('business_id', businessId)
  sp.set('limit', String(limit))
  return fetchJson<AutomationApprovalRecord[]>(`/automations/approvals?${sp.toString()}`)
}

export function approveAutomationAction(
  approvalId: string,
  businessId?: string | null,
): Promise<{ approval_id: string; status: string; detail: string }> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<{ approval_id: string; status: string; detail: string }>(
    `/automations/approvals/${encodeURIComponent(approvalId)}/approve${query}`,
    {
      method: 'POST',
      body: JSON.stringify({}),
    },
  )
}

export function rejectAutomationAction(
  approvalId: string,
  businessId?: string | null,
): Promise<{ approval_id: string; status: string; detail: string }> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<{ approval_id: string; status: string; detail: string }>(
    `/automations/approvals/${encodeURIComponent(approvalId)}/reject${query}`,
    {
      method: 'POST',
    },
  )
}

// Phase 6 Step 3: Live Web Research API

export function searchWeb(
  payload: {
    query: string
    category?: ResearchCategory
    search_depth?: 'basic' | 'advanced'
    max_results?: number
    days?: number | null
  },
  businessId?: string | null,
): Promise<SearchResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<SearchResponse>(`/research/search${query}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function createResearchReport(
  payload: {
    query: string
    category?: ResearchCategory
    search_depth?: 'basic' | 'advanced'
    max_results?: number
    days?: number | null
    save_report?: boolean
  },
  businessId?: string | null,
): Promise<ResearchReportResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<ResearchReportResponse>(`/research/report${query}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function listResearchHistory(
  businessId?: string | null,
  limit = 20,
): Promise<ResearchReportResponse[]> {
  const sp = new URLSearchParams()
  if (businessId) sp.set('business_id', businessId)
  sp.set('limit', String(limit))
  return fetchJson<ResearchReportResponse[]>(`/research/history?${sp.toString()}`)
}

export function getResearchReport(
  reportId: string,
  businessId?: string | null,
): Promise<ResearchReportResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<ResearchReportResponse>(
    `/research/reports/${encodeURIComponent(reportId)}${query}`,
  )
}

// Phase 6 Step 4: Google Drive API

export function getGoogleDriveStatus(
  businessId?: string | null,
): Promise<GoogleConnectionStatusResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<GoogleConnectionStatusResponse>(`/integrations/google/drive/status${query}`)
}

export function connectGoogleDrive(businessId?: string | null): Promise<GoogleConnectResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<GoogleConnectResponse>(`/integrations/google/drive/connect${query}`)
}

export function disconnectGoogleDrive(
  businessId?: string | null,
): Promise<GoogleConnectionStatusResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<GoogleConnectionStatusResponse>(`/integrations/google/drive/disconnect${query}`, {
    method: 'DELETE',
  })
}

export function listGoogleDriveFiles(
  params: {
    q?: string
    mime_type?: string
    folder_id?: string | null
    page_size?: number
    page_token?: string | null
  },
  businessId?: string | null,
): Promise<DriveFileListResponse> {
  const sp = new URLSearchParams()
  if (businessId) sp.set('business_id', businessId)
  if (params.q) sp.set('q', params.q)
  if (params.mime_type) sp.set('mime_type', params.mime_type)
  if (params.folder_id) sp.set('folder_id', params.folder_id)
  if (params.page_size) sp.set('page_size', String(params.page_size))
  if (params.page_token) sp.set('page_token', params.page_token)
  const qs = sp.toString()
  return fetchJson<DriveFileListResponse>(`/integrations/google/drive/files${qs ? `?${qs}` : ''}`)
}

export function getGoogleDriveFileDetail(
  fileId: string,
  businessId?: string | null,
): Promise<DriveFileDetailResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<DriveFileDetailResponse>(
    `/integrations/google/drive/files/${encodeURIComponent(fileId)}${query}`,
  )
}

export function getGoogleDriveFileContent(
  fileId: string,
  businessId?: string | null,
): Promise<DriveFileContentResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<DriveFileContentResponse>(
    `/integrations/google/drive/files/${encodeURIComponent(fileId)}/content${query}`,
  )
}

export function analyzeGoogleDriveFile(
  fileId: string,
  payload: { mode: 'summary' | 'insights' | 'tasks' | 'qa'; question?: string },
  businessId?: string | null,
): Promise<DriveAnalyzeResponse> {
  const query = businessId ? `?business_id=${encodeURIComponent(businessId)}` : ''
  return fetchJson<DriveAnalyzeResponse>(
    `/integrations/google/drive/files/${encodeURIComponent(fileId)}/analyze${query}`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
}
