export type NavSectionId =
  | 'overview'
  | 'assistant'
  | 'inbox'
  | 'calendar'
  | 'tasks'
  | 'customers'
  | 'bi'
  | 'research'
  | 'marketing'
  | 'memory'
  | 'integrations'
  | 'settings'

export interface AuthUser {
  id: string
  email: string
  full_name: string
  is_active: boolean
  last_login_at?: string | null
  created_at: string
}

export interface Business {
  id: string
  owner_id: string
  name: string
  industry: string
  timezone: string
  currency: string
  is_active: boolean
  created_at: string
}

export interface TokenResponse {
  access_token: string
  refresh_token: string
  token_type: string
  expires_in_minutes: number
  user: AuthUser
  businesses: Business[]
}

export interface AuthMeResponse {
  user: AuthUser
  businesses: Business[]
}

export interface DatabaseHealth {
  status: 'connected' | 'disconnected'
  engine: string
  detail?: string | null
}

export interface HealthResponse {
  status: 'ok' | 'degraded'
  service: string
  version: string
  environment: string
  database: DatabaseHealth
}

export interface MetricItem {
  id: string
  label: string
  value: string
  delta: string
  note: string
  trend: 'up' | 'down' | 'neutral'
}

export interface MeetingItem {
  id: string
  title: string
  time_range: string
  participants: string[]
  location: string
  status: 'confirmed' | 'pending_approval' | 'conflict'
  brief: string
}

export type TaskPriority = 'critical' | 'high' | 'normal' | 'medium' | 'low'
export type ReminderStatus = 'pending' | 'completed' | 'dismissed'

export interface TaskItem {
  id: string
  title: string
  description?: string | null
  due_label: string
  due_at?: string | null
  priority: TaskPriority
  category: string
  completed: boolean
  is_overdue?: boolean
  created_at?: string | null
  completed_at?: string | null
}

export interface ReminderItem {
  id: string
  title: string
  remind_at: string
  status: ReminderStatus
  task_id?: string | null
  is_due: boolean
  created_at?: string | null
}

export type CustomerStatus = 'active' | 'inactive' | 'archived'
export type InteractionChannel = 'call' | 'email' | 'meeting' | 'note' | 'other'

export interface CustomerInteractionItem {
  id: string
  customer_id: string
  channel: InteractionChannel | string
  summary: string
  next_step?: string | null
  occurred_at: string
  created_at?: string | null
}

export interface CustomerSummary {
  id: string
  name: string
  email?: string | null
  phone?: string | null
  company: string
  stage: string
  status: CustomerStatus | string
  notes?: string | null
  interaction_count: number
  last_interaction_at?: string | null
  last_interaction_summary?: string | null
  next_step?: string | null
  needs_followup: boolean
  created_at?: string | null
  updated_at?: string | null
}

export interface CustomerDetail extends CustomerSummary {
  interactions: CustomerInteractionItem[]
}

export interface CustomerInsights {
  customer_id: string
  insights_available: boolean
  summary: string
  suggested_next_steps: string[]
  is_ai_generated: boolean
}

export type ActivityType = 'revenue' | 'expense' | 'operation'

export interface BusinessActivityItem {
  id: string
  activity_type: ActivityType | string
  title: string
  amount: number
  currency: string
  category: string
  notes?: string | null
  recorded_at: string
  created_at?: string | null
}

export interface MonthlyBreakdownItem {
  month: string
  revenue: number
  expenses: number
  net: number
}

export interface CategoryBreakdownItem {
  category: string
  activity_type: string
  total: number
  count: number
}

export interface BusinessSummary {
  currency: string
  activity_count: number
  has_data: boolean
  total_revenue: number
  total_expenses: number
  net_balance: number
  current_month_revenue: number
  current_month_expenses: number
  previous_month_revenue: number
  previous_month_expenses: number
  has_prior_month_data: boolean
  monthly_breakdown: MonthlyBreakdownItem[]
  category_breakdown: CategoryBreakdownItem[]
  recent_activities: BusinessActivityItem[]
  insufficient_data_note?: string | null
}

export interface BIAnalyzeResponse {
  calculated_facts: Record<string, unknown>
  ai_interpretation: string
  is_ai_generated: boolean
}

export type BriefingLength = 'concise' | 'detailed'

export interface BriefingPreferences {
  auto_play_on_login: boolean
  voice_name: string | null
  speech_rate: number
  briefing_length: BriefingLength
}

export interface BriefingPriorityItem {
  rank: number
  category: string
  title: string
  detail: string
  target_section: NavSectionId
}

export interface ExecutiveBriefingResponse {
  greeting: string
  date_label: string
  business_id: string
  workspace_name: string
  briefing_length: BriefingLength
  spoken_script: string
  summary_points: string[]
  priorities: BriefingPriorityItem[]
  counts: {
    pending_tasks: number
    overdue_tasks: number
    unread_emails: number
    upcoming_meetings: number
    customer_followups: number
    due_reminders: number
    upcoming_reminders: number
  }
  integrations: {
    gmail_connected: boolean
    calendar_connected: boolean
  }
  financial_note?: string | null
}

export interface EmailItem {
  id: string
  sender: string
  sender_role: string
  subject: string
  summary: string
  received_at: string
  urgency: 'urgent' | 'important' | 'normal'
  requires_reply: boolean
}

export interface FollowUpItem {
  id: string
  customer_name: string
  company: string
  stage: string
  last_contact: string
  next_step: string
  owner_agent: string
}

export interface BusinessActivitySummary {
  revenue_mtd: string
  expenses_mtd: string
  net_margin: string
  active_leads: number
  team_focus: string
  highlights: string[]
}

export interface RecommendationItem {
  id: string
  title: string
  rationale: string
  suggested_agent: string
  requires_approval: boolean
  action_prompt: string
}

export interface DashboardOverviewResponse {
  greeting: string
  date_label: string
  business_id: string
  workspace_name: string
  executive_summary: string
  metrics: MetricItem[]
  meetings: MeetingItem[]
  tasks: TaskItem[]
  important_emails: EmailItem[]
  customer_followups: FollowUpItem[]
  business_activity: BusinessActivitySummary
  recommendations: RecommendationItem[]
  suggested_prompts: string[]
}

export interface SuggestedAction {
  action_type: string
  title: string
  description: string
  requires_approval: boolean
  agent_hint: string
}

export interface StructuredAIOutput {
  message: string
  intent: string
  confidence: number
  requires_clarification: boolean
  suggested_actions: SuggestedAction[]
  tool_calls: Record<string, unknown>[]
  execution_status: 'response_only'
}

export interface TokenUsage {
  prompt_tokens?: number | null
  completion_tokens?: number | null
  total_tokens?: number | null
}

export interface AIChatResponse {
  conversation_id: string
  message_id: string
  provider: string
  model: string
  usage?: TokenUsage | null
  response: StructuredAIOutput
}

export interface AIProviderInfo {
  id: string
  name: string
  available: boolean
  is_default: boolean
  default_model: string
  status_reason?: string | null
}

export interface AIModelInfo {
  id: string
  provider: string
  label: string
  is_default: boolean
  supports_streaming: boolean
  supports_structured_json: boolean
}

export interface ConversationSummary {
  id: string
  business_id: string
  title: string
  status: string
  created_at: string
  updated_at: string
  message_count: number
}

export interface ExecutionPlanStep {
  step_number: number
  title: string
  description: string
  assigned_agent: string
  depends_on: number[]
  expected_output: string
  operation_scope: 'response_only' | 'internal_read' | 'internal_write' | 'external_action'
  requires_approval: boolean
}

export interface ActionProposal {
  action_type: string
  title: string
  description: string
  assigned_agent: string
  operation_scope: 'response_only' | 'internal_read' | 'internal_write' | 'external_action'
  risk_level: 'low' | 'sensitive'
  requires_approval: boolean
  status: 'proposed' | 'awaiting_approval'
}

export type OrchestratorStatus =
  | 'analyzing'
  | 'planning'
  | 'routing'
  | 'running'
  | 'awaiting_approval'
  | 'partially_completed'
  | 'completed'
  | 'failed'

export interface AgentResultItem {
  agent_id: string
  agent_name: string
  step_number: number
  status: 'pending' | 'running' | 'completed' | 'partially_completed' | 'awaiting_approval' | 'unavailable' | 'failed'
  operation_scope: 'response_only' | 'internal_read' | 'internal_write' | 'external_action'
  summary: string
  approval_required: boolean
  error_message?: string | null
  duration_ms: number
}

export interface OrchestratorRunResponse {
  execution_id: string
  conversation_id: string
  message_id: string
  intent: string
  intent_confidence: number
  intent_explanation: string
  complexity: 'simple' | 'complex'
  requires_planning: boolean
  execution_plan: ExecutionPlanStep[]
  agent_results: AgentResultItem[]
  selected_agents: string[]
  operation_scope: 'response_only' | 'internal_read' | 'internal_write' | 'external_action'
  action_proposals: ActionProposal[]
  approval_required: boolean
  approval_status: string
  execution_status: OrchestratorStatus
  final_response: string
  provider: string
  model: string
  error_message?: string | null
}

export interface MessageRecordResponse {
  id: string
  conversation_id: string
  role: 'user' | 'assistant' | 'system'
  content: string
  metadata_json?: {
    execution_id?: string
    provider?: string
    model?: string
    intent?: string
    confidence?: number
    intent_confidence?: number
    intent_explanation?: string
    complexity?: 'simple' | 'complex'
    requires_planning?: boolean
    execution_plan?: ExecutionPlanStep[]
    agent_results?: AgentResultItem[]
    selected_agents?: string[]
    operation_scope?: 'response_only' | 'internal_read' | 'internal_write' | 'external_action'
    action_proposals?: ActionProposal[]
    approval_required?: boolean
    approval_status?: string
    execution_status?: OrchestratorStatus | 'response_only'
    requires_clarification?: boolean
    suggested_actions?: SuggestedAction[]
    usage?: TokenUsage | null
  } | null
  created_at: string
}

export interface ConversationDetailResponse {
  conversation: ConversationSummary
  messages: MessageRecordResponse[]
}

export interface GoogleConnectResponse {
  authorization_url: string
  state: string
}

export interface GoogleConnectionStatusResponse {
  provider: string
  connected: boolean
  status: string
  account_email?: string | null
  scopes: string[]
  expires_at?: string | null
}

export interface GmailMessageSummary {
  id: string
  thread_id: string
  sender: string
  recipient: string
  subject: string
  date: string
  snippet: string
  unread: boolean
}

export interface GmailMessageListResponse {
  messages: GmailMessageSummary[]
  next_page_token?: string | null
  result_size_estimate: number
}

export interface GmailMessageDetailResponse extends GmailMessageSummary {
  body_text: string
  body_html?: string | null
  labels: string[]
  cc?: string
  message_id_header?: string | null
  references_header?: string | null
}

export interface GmailDraftResponse {
  mode: string
  tone: string
  to: string[]
  cc: string[]
  bcc: string[]
  subject: string
  body: string
  thread_id?: string | null
  in_reply_to?: string | null
  references?: string | null
  draft_hash: string
  thread_summary?: string | null
}

export interface GmailSendApprovalResponse {
  approval_id: string
  status: string
  draft_hash: string
  to: string[]
  cc: string[]
  bcc: string[]
  subject: string
  body: string
  thread_id?: string | null
  gmail_message_id?: string | null
  gmail_thread_id?: string | null
  detail?: string | null
}

export interface CalendarAttendee {
  email: string
  display_name?: string | null
  response_status?: string | null
}

export interface GoogleCalendarEventSummary {
  id: string
  title: string
  start_time: string
  end_time: string
  time_zone?: string | null
  all_day: boolean
  location: string
  status: string
  attendees: CalendarAttendee[]
  has_conflict: boolean
  meet_link?: string | null
  conference_status?: string | null
  conference_id?: string | null
}

export interface CalendarConflictPair {
  event_a_id: string
  event_a_title: string
  event_b_id: string
  event_b_title: string
}

export interface CalendarEventListResponse {
  events: GoogleCalendarEventSummary[]
  conflicts: CalendarConflictPair[]
  conflict_count: number
  next_page_token?: string | null
  time_zone?: string | null
}

export interface CalendarEventDetailResponse extends GoogleCalendarEventSummary {
  description: string
  organizer_email?: string | null
  html_link?: string | null
  etag?: string | null
}

export interface CalendarSlotSuggestion {
  start_time: string
  end_time: string
  time_zone: string
}

export interface CalendarApprovalResponse {
  approval_id: string
  operation: string
  status: string
  action_hash: string
  event_id?: string | null
  title: string
  start_time?: string | null
  end_time?: string | null
  time_zone: string
  location: string
  attendees: string[]
  conflicts: GoogleCalendarEventSummary[]
  suggested_slots: CalendarSlotSuggestion[]
  google_event_id?: string | null
  html_link?: string | null
  meet_link?: string | null
  conference_status?: string | null
  conference_id?: string | null
  add_meeting_link?: boolean
  detail?: string | null
}

export interface CalendarAIScheduleResponse {
  operation: string
  summary: string
  proposed_event?: {
    title: string
    description: string
    start_time: string
    end_time: string
    time_zone: string
    location: string
    attendees: string[]
    add_meeting_link?: boolean
    reminder_minutes?: number | null
  } | null
  target_event_id?: string | null
  missing_fields: string[]
  conflicts: GoogleCalendarEventSummary[]
  suggested_slots: CalendarSlotSuggestion[]
}

export interface ContactCrmMatch {
  customer_id: string
  customer_name: string
  customer_email?: string | null
  customer_company: string
  customer_stage: string
  match_reason: string
}

export interface GoogleContactSummary {
  resource_name: string
  display_name: string
  emails: string[]
  phones: string[]
  organization: string
  job_title: string
  photo_url?: string | null
  is_duplicate: boolean
  duplicate_reason?: string | null
  crm_matches: ContactCrmMatch[]
}

export interface GoogleContactListResponse {
  contacts: GoogleContactSummary[]
  next_page_token?: string | null
  total_people: number
  duplicate_count: number
}

export interface GoogleContactDetailResponse extends GoogleContactSummary {
  biography: string
  addresses: string[]
}

export type CommunicationSourceType = 'gmail' | 'crm' | 'calendar_context'
export type CommunicationPriorityType = 'critical' | 'high' | 'normal' | 'low'

export interface CustomerAssociation {
  customer_id: string
  name: string
  email?: string | null
  company: string
  stage: string
}

export interface UnifiedCommunicationItem {
  id: string
  source: CommunicationSourceType
  record_type: 'message' | 'interaction' | 'meeting_context'
  source_record_id: string
  thread_id?: string | null
  thread_count: number
  sender: string
  recipient: string
  title: string
  preview: string
  timestamp: string
  unread: boolean
  priority: CommunicationPriorityType
  priority_reason?: string
  ai_classified?: boolean
  needs_reply?: boolean
  waiting_duration?: string | null
  followup_recommended?: boolean
  recommended_followup_date?: string | null
  followup_date_is_ai_recommendation?: boolean
  overdue_followup?: boolean
  customer?: CustomerAssociation | null
  metadata: Record<string, unknown>
}

export interface UnifiedCommunicationDetail extends UnifiedCommunicationItem {
  body_text: string
  body_html?: string | null
  labels: string[]
}

export interface SourceStatusInfo {
  connected: boolean
  status: string
  account_email?: string | null
  error?: string | null
}

export interface CommunicationListResponse {
  items: UnifiedCommunicationItem[]
  total: number
  page: number
  page_size: number
  has_more: boolean
  sources_status: Record<string, SourceStatusInfo>
  partial_errors: string[]
}

export interface CommunicationAnalyzeResponse {
  communication_id: string
  source: CommunicationSourceType
  priority: CommunicationPriorityType
  summary: string
  decisions: string[]
  requests: string[]
  pending_responses: string[]
  deadlines: string[]
  suggested_actions: {
    action_type: string
    label: string
    reason: string
    requires_approval: boolean
  }[]
  ai_generated: boolean
  provider?: string | null
  model?: string | null
}

export interface CommunicationBriefingResponse {
  generated_at: string
  critical_emails: UnifiedCommunicationItem[]
  high_priority_emails: UnifiedCommunicationItem[]
  unanswered_customer_emails: UnifiedCommunicationItem[]
  important_messages: UnifiedCommunicationItem[]
  messages_requiring_replies: UnifiedCommunicationItem[]
  pending_customer_followups: UnifiedCommunicationItem[]
  overdue_followups: UnifiedCommunicationItem[]
  upcoming_meeting_context: UnifiedCommunicationItem[]
  recommended_actions: string[]
  ai_generated_summary: string
  sources_status: Record<string, SourceStatusInfo>
  partial_errors: string[]
}

export interface UpcomingMeetingCard {
  id: string
  title: string
  start_time: string
  end_time: string
  location: string
  meet_link?: string | null
  participants: string[]
  source: string
}

export interface MeetingPrepResponse {
  event_id: string
  title: string
  start_time: string
  end_time: string
  location: string
  meet_link?: string | null
  participants: string[]
  matched_customers: Record<string, unknown>[]
  related_emails: Record<string, unknown>[]
  outstanding_tasks: Record<string, unknown>[]
  discussion_points: string[]
  questions_to_ask: string[]
  objectives: string[]
  missing_context: string[]
  ai_generated_brief: string
}

export interface MeetingActionItem {
  title: string
  description: string
  owner?: string | null
  due_label: string
  priority: 'high' | 'medium' | 'low'
}

export interface MeetingAnalysisResponse {
  analysis_id: string
  event_id?: string | null
  meeting_title: string
  summary: string
  discussion_points: string[]
  decisions: string[]
  action_items: MeetingActionItem[]
  unresolved_questions: string[]
  risks_and_blockers: string[]
  next_steps: string[]
  missing_info: string[]
  created_at: string
  provider?: string | null
  model?: string | null
}

export interface MeetingHistoryItem {
  analysis_id: string
  meeting_title: string
  summary: string
  decision_count: number
  action_item_count: number
  created_at: string
}

export interface WorkflowTemplateInfo {
  id: string
  name: string
  description: string
  agents: string[]
  execution_mode: 'sequential' | 'parallel'
  default_prompt: string
}

export interface AutomationApprovalRecord {
  id: string
  agent_name: string
  action_type: string
  risk_level: string
  summary: string
  status: string
  created_at: string
  decided_at?: string | null
}

export interface AutomationExecutionRecord {
  id: string
  agent_name: string
  intent: string
  status: string
  selected_agents?: string[] | null
  approval_status: string
  input_summary?: string | null
  output_summary?: string | null
  duration_ms?: number | null
  created_at: string
}

export type ResearchCategory =
  | 'competitor_analysis'
  | 'market_research'
  | 'industry_research'
  | 'product_comparison'
  | 'pricing_analysis'
  | 'business_opportunities'
  | 'technology_research'
  | 'general_research'

export interface SearchSource {
  title: string
  url: string
  domain: string
  snippet: string
  published_date?: string | null
  content: string
  retrieved_at: string
  score?: number | null
}

export interface SearchResponse {
  query: string
  category: ResearchCategory
  search_depth: 'basic' | 'advanced'
  provider: string
  live_search_performed: boolean
  total_results: number
  results: SearchSource[]
  retrieved_at: string
  error?: string | null
}

export interface CitationItem {
  id: number
  title: string
  url: string
  domain: string
  published_date?: string | null
  snippet: string
}

export interface ResearchReportStructure {
  research_question: string
  research_type: ResearchCategory
  executive_summary: string
  key_findings: string[]
  detailed_analysis: string
  comparisons: string[]
  opportunities: string[]
  risks: string[]
  recommendations: string[]
  information_gaps: string[]
  contradictions: string[]
  citations: CitationItem[]
  live_web_used: boolean
}

export interface ResearchReportResponse {
  id?: string | null
  business_id: string
  conversation_id?: string | null
  research_query: string
  research_type: string
  report: ResearchReportStructure
  sources: SearchSource[]
  provider?: string | null
  model?: string | null
  created_at?: string | null
}

export interface DriveFileSummary {
  id: string
  name: string
  mime_type: string
  is_folder: boolean
  size_bytes?: number | null
  modified_time?: string | null
  web_view_link?: string | null
  owner_email?: string | null
  supported_for_analysis: boolean
}

export interface DriveFileListResponse {
  files: DriveFileSummary[]
  next_page_token?: string | null
}

export interface DriveFileDetailResponse extends DriveFileSummary {
  description: string
  parents: string[]
  created_time?: string | null
}

export interface DriveFileContentResponse {
  id: string
  name: string
  mime_type: string
  supported: boolean
  extracted_text: string
  char_count: number
  truncated: boolean
  unsupported_reason?: string | null
  web_view_link?: string | null
}

export interface DriveAnalyzeResponse {
  file_id: string
  file_name: string
  mime_type: string
  mode: string
  answer: string
  key_points: string[]
  action_items: string[]
  source_reference: string
  web_view_link?: string | null
  provider?: string | null
  model?: string | null
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: string
  isError?: boolean
  aiMeta?: {
    provider: string
    model: string
    usage?: TokenUsage | null
    structured: StructuredAIOutput
  }
  orchestrationMeta?: {
    execution_id: string
    intent: string
    intent_confidence: number
    intent_explanation: string
    complexity: 'simple' | 'complex'
    requires_planning: boolean
    execution_plan: ExecutionPlanStep[]
    agent_results: AgentResultItem[]
    selected_agents: string[]
    operation_scope: string
    action_proposals: ActionProposal[]
    approval_required: boolean
    approval_status: string
    execution_status: OrchestratorStatus
    provider: string
    model: string
  }
}
