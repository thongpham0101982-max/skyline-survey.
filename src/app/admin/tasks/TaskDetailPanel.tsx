"use client"
import { confirmDialog } from "@/lib/confirmDialog";
import { notify } from "@/lib/notify";

import React, { useState, useEffect, useRef } from "react"
import {
  X,
  Send,
  Paperclip,
  Download,
  Trash2,
  MessageSquare,
  File,
  Image,
  FileText,
  Clock,
  User,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ShieldCheck,
  Users,
  Flag,
  CheckSquare,
  AtSign,
  ArrowRight,
  CornerDownRight,
  Sparkles,
  History,
  ListChecks,
  Link2,
  Play,
  PauseCircle,
  RotateCcw,
  Plus,
  ExternalLink,
  Mail,
  Video,
  CalendarPlus,
  Calendar,
  Lock,
} from "lucide-react"
import {
  getTaskDetails,
  addTaskComment,
  deleteTaskComment,
  addTaskAttachment,
  deleteTaskAttachment,
  updateCommentActionStatus,
} from "./collab_actions"
import {
  getTaskFullGovernanceDetails,
  transitionTaskWorkflow,
  toggleTaskChecklistStep,
  confirmAndAcceptQaTask,
  rejectOrFeedbackQaTask,
  resendQaTaskAssignmentEmail,
} from "./qa_workspace_actions"
import {
  WORKFLOW_STATUS_LABELS,
  type QaTaskWorkflowStatus,
} from "@/lib/qa-workspace/types"
import { DateInput } from "@/components/ui/date-input"

function getFileIcon(contentType: string) {
  if (contentType.startsWith("image")) return Image
  if (contentType.includes("pdf")) return FileText
  return File
}

function formatSize(bytes: number) {
  if (bytes < 1024) return bytes + " B"
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + " KB"
  return (bytes / 1048576).toFixed(1) + " MB"
}

function formatTime(dateStr: string) {
  const d = new Date(dateStr)
  const now = new Date()
  const diffMs = now.getTime() - d.getTime()
  const diffMin = Math.floor(diffMs / 60000)
  if (diffMin < 1) return "Vừa xong"
  if (diffMin < 60) return diffMin + " phút trước"
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return diffHr + " giờ trước"
  return (
    d.toLocaleDateString("vi-VN") +
    " " +
    d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
  )
}

const COMMENT_TYPES = [
  {
    value: "GENERAL",
    label: "Trao đổi",
    icon: MessageSquare,
    color: "text-slate-600 bg-slate-100 hover:bg-slate-200",
  },
  {
    value: "PROGRESS",
    label: "Cập nhật tiến độ",
    icon: Clock,
    color: "text-blue-700 bg-blue-50 hover:bg-blue-100",
  },
  {
    value: "BLOCKER",
    label: "Vướng mắc",
    icon: AlertTriangle,
    color: "text-red-700 bg-red-50 hover:bg-red-100",
  },
  {
    value: "COOPERATION",
    label: "Phối hợp",
    icon: Users,
    color: "text-amber-700 bg-amber-50 hover:bg-amber-100",
  },
  {
    value: "CONCLUSION",
    label: "Kết luận chỉ đạo",
    icon: Sparkles,
    color: "text-emerald-700 bg-emerald-50 hover:bg-emerald-100",
  },
]

const WORKFLOW_PIPELINE: QaTaskWorkflowStatus[] = [
  "DRAFT",
  "ASSIGNED",
  "IN_PROGRESS",
  "PENDING_REVIEW",
  "COMPLETED",
]

interface TaskDetailPanelProps {
  task: any
  currentUserId: string
  isAdmin: boolean
  allStaffUsers?: any[]
  initialTab?: string | null
  initialAction?: string | null
  onClose: () => void
  onTaskUpdated?: () => void
}

export function TaskDetailPanel({
  task,
  currentUserId,
  isAdmin,
  allStaffUsers = [],
  initialTab = null,
  initialAction = null,
  onClose,
  onTaskUpdated,
}: TaskDetailPanelProps) {
  const [tab, setTab] = useState<
    "roadmap" | "review" | "comments" | "attachments" | "history"
  >(() => {
    if (
      initialTab &&
      ["roadmap", "review", "comments", "attachments", "history"].includes(initialTab)
    ) {
      return initialTab as any
    }
    return "roadmap"
  })

  // Governance state loaded from server
  const [qaMeta, setQaMeta] = useState<any>(task.qaMeta || null)
  const [deadlineInfo, setDeadlineInfo] = useState<any>(task.deadlineInfo || null)
  const [checklistStats, setChecklistStats] = useState<any>(
    task.checklistStats || { totalSteps: 0, completedSteps: 0, percent: 0 }
  )
  const [auditLogs, setAuditLogs] = useState<any[]>([])

  // Workflow transition form states
  const normalizeEvidenceLinks = (raw: any): string[] => {
    if (!Array.isArray(raw)) return []
    return raw
      .map((item: any) => (typeof item === "string" ? item : item?.url || item?.title || ""))
      .filter(Boolean)
  }

  const [resultSummaryInput, setResultSummaryInput] = useState(
    task.qaMeta?.resultSummary || task.staffNote || ""
  )
  const [evidenceLinksInput, setEvidenceLinksInput] = useState<string[]>(
    normalizeEvidenceLinks(task.qaMeta?.evidenceLinks)
  )
  const [newEvidenceUrl, setNewEvidenceUrl] = useState("")
  const [reviewCommentInput, setReviewCommentInput] = useState(
    task.qaMeta?.reviewComment || ""
  )
  const [reviewRatingInput, setReviewRatingInput] = useState<
    "DAT_CHUAN" | "XUAT_SAC" | "CAN_BO_SUNG"
  >(task.qaMeta?.reviewRating || "DAT_CHUAN")
  const [reasonModal, setReasonModal] = useState<{
    toStatus: QaTaskWorkflowStatus
    title: string
  } | null>(null)
  const [reasonText, setReasonText] = useState("")
  const [workflowMsg, setWorkflowMsg] = useState<{
    type: "error" | "success"
    text: string
  } | null>(null)
  const [transitioning, setTransitioning] = useState(false)

  // Collab comments & attachments state
  const [comments, setComments] = useState<any[]>([])
  const [attachments, setAttachments] = useState<any[]>([])
  const [newComment, setNewComment] = useState("")
  const [commentType, setCommentType] = useState<string>("GENERAL")
  const [actionAssigneeId, setActionAssigneeId] = useState<string>("")
  const [actionDueDate, setActionDueDate] = useState<string>("")
  const [mentionedUserIds, setMentionedUserIds] = useState<string[]>([])
  const [showMentionMenu, setShowMentionMenu] = useState(false)
  const [mentionFilter, setMentionFilter] = useState("")

  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [resendingEmail, setResendingEmail] = useState(false)

  // Online Meeting Scheduler + AI Task Summary state
  const [showMeetingModal, setShowMeetingModal] = useState(false)
  const [meetingTitle, setMeetingTitle] = useState(`Họp rà soát: ${task.title}`)
  const [meetingDate, setMeetingDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [meetingTime, setMeetingTime] = useState("14:00")
  const [meetingDurationMin, setMeetingDurationMin] = useState(45)
  const [meetingLink, setMeetingLink] = useState("")
  const [meetingAgenda, setMeetingAgenda] = useState("")
  const [savingMeeting, setSavingMeeting] = useState(false)

  const [aiSummaryLoading, setAiSummaryLoading] = useState(false)
  const [aiSummaryMarkdown, setAiSummaryMarkdown] = useState<string | null>(null)

  const handleGenerateAiSummary = async () => {
    setAiSummaryLoading(true)
    try {
      const resp = await fetch("/api/admin/qa-workspace/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "AI_STUDIO_DRAFT",
          studioMode: "SUMMARIZE_TASK",
          taskId: task.id,
        }),
      })
      const json = await resp.json()
      if (json.success && json.markdown) {
        setAiSummaryMarkdown(json.markdown)
      } else {
        setWorkflowMsg({ type: "error", text: json.error || "Không tạo được tóm tắt AI" })
      }
    } catch {
      setWorkflowMsg({ type: "error", text: "Lỗi kết nối dịch vụ AI tóm tắt công việc" })
    } finally {
      setAiSummaryLoading(false)
    }
  }

  const handleScheduleMeeting = async (downloadIcs: boolean) => {
    if (!meetingTitle.trim() || !meetingDate || !meetingTime) return
    setSavingMeeting(true)
    try {
      const startDt = new Date(`${meetingDate}T${meetingTime}:00`)
      const endDt = new Date(startDt.getTime() + meetingDurationMin * 60000)
      const formattedDate = startDt.toLocaleDateString("vi-VN")

      const commentBody = [
        `📅 [LỊCH HỌP TRỰC TUYẾN] ${meetingTitle.trim()}`,
        `• Thời gian: ${meetingTime} ngày ${formattedDate} (${meetingDurationMin} phút)`,
        meetingLink.trim() ? `• Link / Phòng họp: ${meetingLink.trim()}` : "",
        meetingAgenda.trim() ? `• Nội dung họp: ${meetingAgenda.trim()}` : "",
      ]
        .filter(Boolean)
        .join("\n")

      const res = await addTaskComment(task.id, commentBody, { commentType: "COOPERATION" })
      if (res.success) {
        if (downloadIcs) {
          const toIcsUtc = (d: Date) =>
            d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z")
          const icsContent = [
            "BEGIN:VCALENDAR",
            "VERSION:2.0",
            "PRODID:-//Sky-Line SSM//QA Workspace//VI",
            "BEGIN:VEVENT",
            `UID:ssm-meeting-${task.id}-${Date.now()}@skylineschool.edu.vn`,
            `DTSTAMP:${toIcsUtc(new Date())}`,
            `DTSTART:${toIcsUtc(startDt)}`,
            `DTEND:${toIcsUtc(endDt)}`,
            `SUMMARY:${meetingTitle.trim().replace(/\n/g, " ")}`,
            `DESCRIPTION:${(meetingAgenda.trim() || task.title).replace(/\n/g, "\\n")}`,
            meetingLink.trim() ? `LOCATION:${meetingLink.trim()}` : "",
            "END:VEVENT",
            "END:VCALENDAR",
          ]
            .filter(Boolean)
            .join("\r\n")

          const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" })
          const url = URL.createObjectURL(blob)
          const a = document.createElement("a")
          a.href = url
          a.download = `LichHop_${meetingDate}.ics`
          a.click()
          URL.revokeObjectURL(url)
        }
        setShowMeetingModal(false)
        setMeetingAgenda("")
        setWorkflowMsg({
          type: "success",
          text: `Đã thiết lập lịch họp "${meetingTitle.trim()}" vào luồng trao đổi công việc.`,
        })
        await loadAllDetails()
      } else {
        setWorkflowMsg({ type: "error", text: res.error || "Không lưu được lịch họp" })
      }
    } finally {
      setSavingMeeting(false)
    }
  }
  const [rejectReasonInput, setRejectReasonInput] = useState("")
  const [showRejectForm, setShowRejectForm] = useState(false)
  const [acceptanceState, setAcceptanceState] = useState<string>(
    task.acceptanceStatus || "WAITING_CONFIRMATION"
  )

  const commentsEndRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const isAssignee =
    task.assignedToUserId === currentUserId ||
    (Array.isArray(qaMeta?.collaboratorUserIds) &&
      qaMeta.collaboratorUserIds.includes(currentUserId))
  const isReviewerOrManager =
    isAdmin ||
    task.assignedById === currentUserId ||
    qaMeta?.reviewerUserId === currentUserId ||
    qaMeta?.coordinatorUserId === currentUserId ||
    task.taskGroup?.leaderUserId === currentUserId

  useEffect(() => {
    setAcceptanceState(task.acceptanceStatus || "WAITING_CONFIRMATION")
    if (
      initialTab &&
      ["roadmap", "review", "comments", "attachments", "history"].includes(initialTab)
    ) {
      setTab(initialTab as any)
    }
    loadAllDetails()
  }, [task.id, initialTab])

  const loadAllDetails = async () => {
    setLoading(true)
    const [collabRes, govRes] = await Promise.all([
      getTaskDetails(task.id),
      getTaskFullGovernanceDetails(task.id),
    ])

    if (collabRes.success) {
      setComments(collabRes.comments)
      setAttachments(collabRes.attachments)
    }
    if (govRes.success) {
      const resolvedMeta = govRes.metadata || govRes.qaMeta || task.qaMeta || null
      setQaMeta(resolvedMeta)
      setDeadlineInfo(govRes.deadlineInfo || task.deadlineInfo || null)
      setChecklistStats(
        govRes.checklistStats ||
          task.checklistStats || { totalSteps: 0, completedSteps: 0, percent: 0 }
      )
      setAuditLogs(govRes.auditLogs || [])
      setResultSummaryInput(resolvedMeta?.resultSummary || task.staffNote || "")
      setEvidenceLinksInput(normalizeEvidenceLinks(resolvedMeta?.evidenceLinks))
      setReviewCommentInput(resolvedMeta?.reviewComment || "")
      if (resolvedMeta?.reviewRating) {
        setReviewRatingInput(resolvedMeta.reviewRating as any)
      }
    }
    setLoading(false)
  }

  const handleTransition = async (
    toStatus: QaTaskWorkflowStatus,
    extraReason?: string
  ) => {
    setWorkflowMsg(null)
    setTransitioning(true)
    try {
      const res: any = await transitionTaskWorkflow(task.id, {
        toStatus,
        reason: extraReason || undefined,
        resultSummary: resultSummaryInput,
        evidenceLinks: evidenceLinksInput as any,
        reviewComment: reviewCommentInput || extraReason,
        reviewRating:
          toStatus === "COMPLETED"
            ? reviewRatingInput
            : toStatus === "NEEDS_REVISION"
            ? "CAN_BO_SUNG"
            : undefined,
        expectedVersion: qaMeta?.version,
      })
      if (!res.success) {
        setWorkflowMsg({
          type: "error",
          text: res.error || "Không thể chuyển trạng thái nhiệm vụ.",
        })
      } else {
        if (
          toStatus === "IN_PROGRESS" ||
          toStatus === "PENDING_REVIEW" ||
          toStatus === "COMPLETED"
        ) {
          setAcceptanceState("ACCEPTED")
        }
        const emailNote =
          res.emailsSentCount && res.emailsSentCount > 0
            ? ` (Đã gửi ${res.emailsSentCount} email thông báo)`
            : ""
        setWorkflowMsg({
          type: "success",
          text: `Đã cập nhật trạng thái sang "${WORKFLOW_STATUS_LABELS[toStatus]}"${emailNote}.`,
        })
        setReasonModal(null)
        setReasonText("")
        await loadAllDetails()
        if (onTaskUpdated) onTaskUpdated()
      }
    } finally {
      setTransitioning(false)
    }
  }

  const handleToggleStep = async (stepId: string, nextCompleted: boolean) => {
    setWorkflowMsg(null)
    const res = await toggleTaskChecklistStep(
      task.id,
      stepId,
      nextCompleted,
      qaMeta?.version
    )
    if (!res.success) {
      setWorkflowMsg({
        type: "error",
        text: res.error || "Không thể cập nhật bước thực hiện.",
      })
    } else {
      await loadAllDetails()
      if (onTaskUpdated) onTaskUpdated()
    }
  }

  const handleAddEvidenceLink = () => {
    if (!newEvidenceUrl.trim()) return
    setEvidenceLinksInput(prev => [...prev, newEvidenceUrl.trim()])
    setNewEvidenceUrl("")
  }

  const handleConfirmTask = async () => {
    setWorkflowMsg(null)
    setConfirming(true)
    try {
      const res: any = await confirmAndAcceptQaTask(task.id)
      if (res.success) {
        setAcceptanceState("ACCEPTED")
        setWorkflowMsg({
          type: "success",
          text: `Đã xác nhận tiếp nhận nhiệm vụ và chuyển sang Đang thực hiện${
            res.emailsSentCount ? ` (Đã báo email cho người giao việc)` : ""
          }.`,
        })
        await loadAllDetails()
        if (onTaskUpdated) onTaskUpdated()
      } else {
        setWorkflowMsg({
          type: "error",
          text: res.error || "Không thể xác nhận tiếp nhận công việc.",
        })
      }
    } finally {
      setConfirming(false)
    }
  }

  const handleRejectTask = async () => {
    if (!rejectReasonInput.trim()) {
      setWorkflowMsg({
        type: "error",
        text: "Vui lòng nhập lý do hoặc ý kiến đề xuất điều chỉnh.",
      })
      return
    }
    setRejecting(true)
    try {
      const res: any = await rejectOrFeedbackQaTask(task.id, rejectReasonInput)
      if (res.success) {
        setAcceptanceState("REJECTED")
        setShowRejectForm(false)
        setWorkflowMsg({
          type: "success",
          text: "Đã gửi phản hồi nhận việc và thông báo qua email đến người giao việc.",
        })
        await loadAllDetails()
        if (onTaskUpdated) onTaskUpdated()
      } else {
        setWorkflowMsg({
          type: "error",
          text: res.error || "Không thể gửi phản hồi.",
        })
      }
    } finally {
      setRejecting(false)
    }
  }

  const handleResendEmail = async () => {
    setWorkflowMsg(null)
    setResendingEmail(true)
    try {
      const res: any = await resendQaTaskAssignmentEmail(task.id)
      if (res.success) {
        setWorkflowMsg({
          type: "success",
          text:
            res.sentCount > 0
              ? `Đã gửi email thông báo & yêu cầu xác nhận đến ${res.sentCount} thành viên liên quan.`
              : "Không tìm thấy địa chỉ email hợp lệ của thành viên để gửi.",
        })
        await loadAllDetails()
      } else {
        setWorkflowMsg({
          type: "error",
          text: res.error || "Lỗi gửi lại email thông báo.",
        })
      }
    } finally {
      setResendingEmail(false)
    }
  }

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newComment.trim()) return
    setSending(true)
    const res = await addTaskComment(task.id, newComment, {
      commentType,
      actionAssigneeId: actionAssigneeId || undefined,
      actionDueDate: actionDueDate || undefined,
      mentionedUserIds: mentionedUserIds.length > 0 ? mentionedUserIds : undefined,
    })
    if (res.success && res.comment) {
      setComments(prev => [...prev, res.comment])
      setNewComment("")
      setCommentType("GENERAL")
      setActionAssigneeId("")
      setActionDueDate("")
      setMentionedUserIds([])
      setTimeout(
        () => commentsEndRef.current?.scrollIntoView({ behavior: "smooth" }),
        100
      )
      if (onTaskUpdated) onTaskUpdated()
    } else {
      notify(res.error)
    }
    setSending(false)
  }

  const handleToggleActionStatus = async (
    commentId: string,
    currentStatus: string | null
  ) => {
    const nextStatus = currentStatus === "RESOLVED" ? "PENDING" : "RESOLVED"
    const res = await updateCommentActionStatus(commentId, nextStatus)
    if (res.success) {
      setComments(prev =>
        prev.map(c => (c.id === commentId ? { ...c, actionStatus: nextStatus } : c))
      )
      if (onTaskUpdated) onTaskUpdated()
    } else {
      notify(res.error)
    }
  }

  const handleDeleteComment = async (id: string) => {
    if (!(await confirmDialog("Xóa bình luận này?"))) return
    const res = await deleteTaskComment(id)
    if (res.success) setComments(prev => prev.filter(c => c.id !== id))
    else notify(res.error)
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return
    const file = files[0]
    if (file.size > 4 * 1024 * 1024) {
      notify("Dung lượng tệp tối đa là 4MB!")
      return
    }
    setUploading(true)
    const reader = new FileReader()
    reader.onload = async event => {
      const base64 = event.target?.result as string
      const res = await addTaskAttachment(
        task.id,
        file.name,
        base64,
        file.size,
        file.type || "application/octet-stream"
      )
      if (res.success && res.attachment) {
        setAttachments(prev => [res.attachment, ...prev])
      } else {
        notify(res.error)
      }
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ""
    }
    reader.readAsDataURL(file)
  }

  const handleDeleteAttachment = async (id: string) => {
    if (!(await confirmDialog("Xóa tệp đính kèm này?"))) return
    const res = await deleteTaskAttachment(id)
    if (res.success) setAttachments(prev => prev.filter(a => a.id !== id))
    else notify(res.error)
  }

  const currentWfStatus: QaTaskWorkflowStatus =
    qaMeta?.workflowStatus ||
    (task.progress === "COMPLETED"
      ? "COMPLETED"
      : task.progress === "IN_PROGRESS"
      ? "IN_PROGRESS"
      : "ASSIGNED")

  const rawChecklistItems: any[] = qaMeta?.checklistJson || qaMeta?.checklist || []
  const checklistItems: any[] = [...rawChecklistItems].sort(
    (a, b) => (a?.order ?? 0) - (b?.order ?? 0)
  )
  const userLookup = new Map(allStaffUsers.map(u => [u.id, u]))
  const todayIsoDate = new Date().toISOString().slice(0, 10)
  const formatStepDateVi = (iso?: string | null) => {
    if (!iso) return ""
    const parts = String(iso).slice(0, 10).split("-")
    if (parts.length !== 3) return iso
    return `${parts[2]}/${parts[1]}/${parts[0]}`
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-xs">
      <div className="relative w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col z-10 border-l border-slate-200 animate-in slide-in-from-right duration-200">
        {/* Header — Sky-Line Deep Pine (#003B3A) */}
        <div className="px-6 py-4 border-b border-[#003B3A] bg-[#003B3A] text-white">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 flex-wrap mb-1.5">
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-white/12 text-[#CCFBF1] border border-white/20">
                  {task.category}
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-white/10 text-teal-100 tabular-nums">
                  Phiên bản v{qaMeta?.version || 1}
                </span>
                {acceptanceState === "ACCEPTED" && (
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-[#059669]/30 text-[#A7F3D0] border border-[#059669]/50">
                    Đã xác nhận nhận việc
                  </span>
                )}
                {deadlineInfo?.isOverdue && (
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                      deadlineInfo.code === "OVERDUE_REVIEW"
                        ? "bg-[#D97706] text-white"
                        : "bg-[#E11D48] text-white"
                    }`}
                  >
                    {deadlineInfo.code === "OVERDUE_REVIEW"
                      ? `Chậm duyệt: ${deadlineInfo.label}`
                      : `Chậm thực hiện: ${deadlineInfo.label}`}
                  </span>
                )}
              </div>
              <h3 className="text-base font-extrabold text-white leading-snug">
                {task.title}
              </h3>
              {(qaMeta as any)?.scopeMeta?.templateSnapshot && (() => {
                const snap = (qaMeta as any).scopeMeta.templateSnapshot
                return (
                  <div className="mt-2 p-2.5 rounded-xl bg-white/10 border border-white/15 text-[11px] text-teal-50 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-[#00A19A] text-white font-bold">
                        Mẫu RACI {snap.itemCode} · v{snap.version}
                      </span>
                      {Array.isArray(snap.rPositions) && snap.rPositions.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-white/15 text-[#5EEAD4] font-semibold">
                          R: {snap.rPositions.join(" + ")}
                        </span>
                      )}
                      {snap.accountablePositionCode && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-100 font-semibold">
                          A: {snap.accountablePositionCode}
                        </span>
                      )}
                      {snap.frequency && (
                        <span className="text-teal-100/90">• {snap.frequency}</span>
                      )}
                    </div>
                    {snap.kpiTarget && (
                      <div className="text-[11px] text-teal-100/95 line-clamp-2">
                        <strong>KPI gốc tại thời điểm giao:</strong> {snap.kpiTarget}
                      </div>
                    )}
                  </div>
                )
              })()}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={aiSummaryLoading}
                onClick={handleGenerateAiSummary}
                title="AI tóm tắt mô tả công việc, trao đổi và bước tiếp theo"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/12 hover:bg-white/20 text-[#5EEAD4] text-[11px] font-semibold border border-white/15 cursor-pointer disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{aiSummaryLoading ? "Đang tóm tắt..." : "AI Tóm tắt"}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowMeetingModal((v) => !v)}
                title="Thiết lập lịch họp trực tuyến cho công việc này"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/12 hover:bg-white/20 text-[#CCFBF1] text-[11px] font-semibold border border-white/15 cursor-pointer"
              >
                <Video className="w-3.5 h-3.5" />
                <span>Lịch họp</span>
              </button>
              {isReviewerOrManager && currentWfStatus !== "DRAFT" && (
                <button
                  type="button"
                  disabled={resendingEmail}
                  onClick={handleResendEmail}
                  title="Gửi email thông báo & yêu cầu xác nhận đến các thành viên liên quan"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/12 hover:bg-white/20 text-[#CCFBF1] text-[11px] font-semibold border border-white/15 cursor-pointer disabled:opacity-50"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>{resendingEmail ? "Đang gửi..." : "Báo mail"}</span>
                </button>
              )}
              <button
                onClick={onClose}
                className="p-2 text-teal-100 hover:text-white rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Thanh trạng thái Luồng chính: Nháp → Đã giao → Đang thực hiện → Chờ duyệt → Hoàn thành */}
          <div className="mt-3 pt-3 border-t border-white/15">
            <div className="flex items-center justify-between gap-1 text-[11px] font-semibold tabular-nums">
              {WORKFLOW_PIPELINE.map((st, idx) => {
                const isActive = currentWfStatus === st
                const currentIdx = WORKFLOW_PIPELINE.indexOf(currentWfStatus)
                const isPassed = currentIdx > idx || currentWfStatus === "COMPLETED"
                return (
                  <React.Fragment key={st}>
                    <div
                      className={`px-2 py-1 rounded-lg flex items-center gap-1 ${
                        isActive
                          ? "bg-[#00A19A] text-white ring-2 ring-[#5EEAD4]"
                          : isPassed
                          ? "bg-[#059669]/30 text-[#A7F3D0]"
                          : "bg-white/10 text-teal-100/75"
                      }`}
                    >
                      <span>{idx + 1}.</span>
                      <span>{WORKFLOW_STATUS_LABELS[st]}</span>
                    </div>
                    {idx < WORKFLOW_PIPELINE.length - 1 && (
                      <ArrowRight className="w-3 h-3 text-teal-200/50 shrink-0" />
                    )}
                  </React.Fragment>
                )
              })}
            </div>
            {(currentWfStatus === "NEEDS_REVISION" ||
              currentWfStatus === "PAUSED" ||
              currentWfStatus === "CANCELLED") && (
              <div className="mt-2 px-3 py-1.5 rounded-lg bg-[#D97706]/25 border border-[#FBBF24]/40 text-amber-100 text-xs font-semibold flex items-center justify-between">
                <span>
                  Trạng thái đặc biệt: {WORKFLOW_STATUS_LABELS[currentWfStatus]}
                </span>
                {qaMeta?.statusReason && (
                  <span className="text-[11px] font-normal">
                    Lý do: {qaMeta.statusReason}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Thông báo kết quả chuyển trạng thái / gửi email / xung đột phiên bản */}
        {workflowMsg && (
          <div
            className={`px-6 py-2.5 text-xs font-bold flex items-center justify-between ${
              workflowMsg.type === "error"
                ? "bg-rose-50 text-rose-800 border-b border-rose-200"
                : "bg-emerald-50 text-emerald-800 border-b border-emerald-200"
            }`}
          >
            <span>{workflowMsg.text}</span>
            <button
              type="button"
              onClick={() => setWorkflowMsg(null)}
              className="text-slate-500 hover:text-slate-800"
            >
              ✕
            </button>
          </div>
        )}

        {/* Khối AI Tóm tắt mô tả công việc */}
        {aiSummaryMarkdown && (
          <div className="px-6 py-3.5 bg-[#F0FDFA] border-b border-teal-200 space-y-2">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#003B3A]">
                <Sparkles className="w-3.5 h-3.5 text-[#008B85]" />
                AI Tóm tắt mô tả công việc &amp; hiện trạng
              </span>
              <button
                type="button"
                onClick={() => setAiSummaryMarkdown(null)}
                className="p-1 rounded-lg hover:bg-teal-100 text-slate-500 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <pre className="whitespace-pre-wrap font-sans text-xs text-slate-700 leading-relaxed max-h-48 overflow-y-auto bg-white p-3 rounded-xl border border-teal-100">
              {aiSummaryMarkdown}
            </pre>
          </div>
        )}

        {/* Khối Thiết lập Lịch họp trực tuyến ngay trong công việc */}
        {showMeetingModal && (
          <div className="px-6 py-4 bg-[#F8FAFC] border-b border-[#E2E8F0] space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#003B3A]">
                <CalendarPlus className="w-4 h-4 text-[#008B85]" />
                Thiết lập lịch họp trực tuyến cho công việc
              </span>
              <button
                type="button"
                onClick={() => setShowMeetingModal(false)}
                className="p-1 rounded-lg hover:bg-slate-200 text-slate-500 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs">
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Tiêu đề cuộc họp
                </label>
                <input
                  type="text"
                  value={meetingTitle}
                  onChange={(e) => setMeetingTitle(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#003B3A] focus:border-[#00A19A] outline-none"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Ngày họp
                </label>
                <DateInput
                  value={meetingDate}
                  onChange={(e) => setMeetingDate(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#00A19A] outline-none"
                />
              </div>
              <div className="sm:col-span-3 flex gap-1.5">
                <div className="flex-1">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Giờ
                  </label>
                  <input
                    type="time"
                    value={meetingTime}
                    onChange={(e) => setMeetingTime(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-2 py-1.5 text-xs text-slate-700 focus:border-[#00A19A] outline-none"
                  />
                </div>
                <div className="w-16">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Phút
                  </label>
                  <select
                    value={meetingDurationMin}
                    onChange={(e) => setMeetingDurationMin(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#E2E8F0] bg-white px-1.5 py-1.5 text-xs text-slate-700 outline-none"
                  >
                    <option value={30}>30</option>
                    <option value={45}>45</option>
                    <option value={60}>60</option>
                    <option value={90}>90</option>
                  </select>
                </div>
              </div>
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Link họp trực tuyến (Google Meet / Teams / Zoom) hoặc Phòng họp
                </label>
                <input
                  type="text"
                  value={meetingLink}
                  onChange={(e) => setMeetingLink(e.target.value)}
                  placeholder="https://meet.google.com/..."
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-[#00A19A] outline-none"
                />
              </div>
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Nội dung / Chương trình họp
                </label>
                <input
                  type="text"
                  value={meetingAgenda}
                  onChange={(e) => setMeetingAgenda(e.target.value)}
                  placeholder="Rà soát tiến độ, chốt đầu ra, tháo gỡ vướng mắc..."
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-slate-700 focus:border-[#00A19A] outline-none"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={savingMeeting}
                onClick={() => handleScheduleMeeting(false)}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white text-[#003B3A] border border-[#E2E8F0] hover:border-[#00A19A] cursor-pointer disabled:opacity-50"
              >
                Đăng lịch lên trao đổi
              </button>
              <button
                type="button"
                disabled={savingMeeting}
                onClick={() => handleScheduleMeeting(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#003B3A] text-white hover:bg-[#005250] cursor-pointer disabled:opacity-50"
              >
                <CalendarPlus className="w-3.5 h-3.5 text-[#5EEAD4]" />
                {savingMeeting ? "Đang lưu..." : "Lưu lịch họp & Tải file .ics"}
              </button>
            </div>
          </div>
        )}

        {/* BANNER XÁC NHẬN TIẾP NHẬN CÔNG VIỆC (KHI MỚI GIAO HOẶC BẤM TỪ EMAIL) */}
        {acceptanceState === "WAITING_CONFIRMATION" &&
          currentWfStatus !== "DRAFT" &&
          currentWfStatus !== "COMPLETED" &&
          currentWfStatus !== "CANCELLED" && (
            <div
              className={`px-6 py-3.5 border-b space-y-2.5 ${
                initialAction === "confirm"
                  ? "bg-[#F0FDFA] border-[#00A19A]/40"
                  : "bg-[#F0FDFA]/80 border-[#CCFBF1]"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-[#003B3A]">
                  <div className="font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-[#00A19A] shrink-0" />
                    <span>Yêu cầu xác nhận tiếp nhận nhiệm vụ</span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Vui lòng xác nhận nhận việc để bắt đầu thực hiện, hoặc gửi ý kiến phản hồi nếu cần điều chỉnh phạm vi / thời hạn.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={confirming}
                    onClick={handleConfirmTask}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#003B3A] hover:bg-[#004D47] text-white text-xs font-bold shadow-2xs cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#5EEAD4]" />
                    <span>
                      {confirming ? "Đang xác nhận..." : "Xác nhận nhận việc & Thực hiện"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowRejectForm(prev => !prev)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    <span>Phản hồi / Đề xuất</span>
                  </button>
                </div>
              </div>

              {showRejectForm && (
                <div className="pt-2 border-t border-[#CCFBF1] space-y-2">
                  <textarea
                    rows={2}
                    value={rejectReasonInput}
                    onChange={e => setRejectReasonInput(e.target.value)}
                    placeholder="Nhập lý do chưa thể nhận việc hoặc nội dung đề xuất điều chỉnh để gửi email báo lại người giao..."
                    className="w-full p-2.5 rounded-xl border border-slate-300 bg-white text-xs focus:border-[#00A19A] focus:outline-none"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowRejectForm(false)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      disabled={rejecting || !rejectReasonInput.trim()}
                      onClick={handleRejectTask}
                      className="px-3.5 py-1.5 rounded-lg bg-[#E11D48] hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {rejecting ? "Đang gửi..." : "Gửi phản hồi qua email"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

        {/* BANNER KHI THÀNH VIÊN ĐÃ GỬI PHẢN HỒI / ĐỀ XUẤT ĐIỀU CHỈNH */}
        {acceptanceState === "REJECTED" && currentWfStatus !== "COMPLETED" && (
          <div className="px-6 py-3 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="text-amber-900">
              <span className="font-bold">Phản hồi nhận việc từ thành viên: </span>
              <span>{task.rejectionReason || qaMeta?.statusReason || "Cần trao đổi lại"}</span>
            </div>
            <button
              type="button"
              disabled={confirming}
              onClick={handleConfirmTask}
              className="px-3 py-1.5 rounded-lg bg-[#003B3A] hover:bg-[#004D47] text-white font-bold cursor-pointer"
            >
              Xác nhận nhận việc ngay
            </button>
          </div>
        )}

        {/* Thanh hành động điều khiển luồng thực hiện & xác nhận hoàn thành tiến độ */}
        <div className="px-6 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {currentWfStatus === "DRAFT" && isReviewerOrManager && (
              <button
                type="button"
                disabled={transitioning}
                onClick={() => handleTransition("ASSIGNED")}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#003B3A] hover:bg-[#004D47] text-white text-xs font-bold cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> Phát hành & Báo mail giao việc
              </button>
            )}

            {currentWfStatus === "ASSIGNED" && (
              <button
                type="button"
                disabled={transitioning || confirming}
                onClick={
                  acceptanceState === "WAITING_CONFIRMATION"
                    ? handleConfirmTask
                    : () => handleTransition("IN_PROGRESS")
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#00A19A] hover:bg-[#008B85] text-white text-xs font-bold cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>
                  {acceptanceState === "WAITING_CONFIRMATION"
                    ? "Xác nhận & Bắt đầu thực hiện"
                    : "Bắt đầu thực hiện"}
                </span>
              </button>
            )}

            {(currentWfStatus === "IN_PROGRESS" ||
              currentWfStatus === "NEEDS_REVISION") && (
              <>
                <button
                  type="button"
                  disabled={transitioning}
                  onClick={() => {
                    setTab("review")
                    handleTransition("PENDING_REVIEW")
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#00A19A] hover:bg-[#008B85] text-white text-xs font-bold cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" /> Báo cáo hoàn thành & Gửi duyệt
                </button>
                {qaMeta?.requiresApproval === false && (
                  <button
                    type="button"
                    disabled={transitioning}
                    onClick={() => handleTransition("COMPLETED")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#059669] hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Xác nhận hoàn thành tiến độ
                  </button>
                )}
              </>
            )}

            {currentWfStatus === "PENDING_REVIEW" && isReviewerOrManager && (
              <>
                <button
                  type="button"
                  disabled={transitioning}
                  onClick={() => handleTransition("COMPLETED")}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#059669] hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Xác nhận hoàn thành (Nghiệm thu)
                </button>
                <button
                  type="button"
                  disabled={transitioning}
                  onClick={() =>
                    setReasonModal({
                      toStatus: "NEEDS_REVISION",
                      title: "Yêu cầu bổ sung / chỉnh sửa kết quả",
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#D97706] hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                >
                  <AlertTriangle className="w-3.5 h-3.5" /> Yêu cầu bổ sung
                </button>
              </>
            )}
          </div>

          {/* Nhóm nút Tạm dừng / Hủy / Mở lại kèm lý do */}
          <div className="flex items-center gap-1.5">
            {currentWfStatus !== "PAUSED" &&
              currentWfStatus !== "COMPLETED" &&
              currentWfStatus !== "CANCELLED" && (
                <button
                  type="button"
                  onClick={() =>
                    setReasonModal({
                      toStatus: "PAUSED",
                      title: "Tạm dừng nhiệm vụ (Bắt buộc nhập lý do)",
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  <PauseCircle className="w-3.5 h-3.5" /> Tạm dừng
                </button>
              )}

            {(currentWfStatus === "COMPLETED" ||
              currentWfStatus === "CANCELLED" ||
              currentWfStatus === "PAUSED") && (
              <button
                type="button"
                onClick={() =>
                  setReasonModal({
                    toStatus: "IN_PROGRESS",
                    title: "Mở lại nhiệm vụ (Bắt buộc nhập lý do)",
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-teal-200 bg-[#F0FDFA] hover:bg-[#CCFBF1]/60 text-[#00736E] text-xs font-bold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Mở lại nhiệm vụ
              </button>
            )}

            {currentWfStatus !== "CANCELLED" && isReviewerOrManager && (
              <button
                type="button"
                onClick={() =>
                  setReasonModal({
                    toStatus: "CANCELLED",
                    title: "Hủy nhiệm vụ (Bắt buộc nhập lý do)",
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[#E11D48] text-xs font-semibold cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" /> Hủy
              </button>
            )}
          </div>
        </div>

        {/* Hộp nhập lý do khi Cần bổ sung / Tạm dừng / Hủy / Mở lại */}
        {reasonModal && (
          <div className="px-6 py-3 bg-amber-50 border-b border-amber-200 space-y-2">
            <div className="text-xs font-extrabold text-amber-900">
              {reasonModal.title}
            </div>
            <textarea
              rows={2}
              value={reasonText}
              onChange={e => setReasonText(e.target.value)}
              placeholder="Nhập rõ lý do hoặc nội dung yêu cầu bổ sung để lưu vào lịch sử xử lý..."
              className="w-full p-2.5 rounded-lg border border-amber-300 bg-white text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setReasonModal(null)
                  setReasonText("")
                }}
                className="px-3 py-1 rounded-lg bg-white border border-slate-300 text-xs font-semibold"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={!reasonText.trim() || transitioning}
                onClick={() => handleTransition(reasonModal.toStatus, reasonText)}
                className="px-3.5 py-1 rounded-lg bg-teal-500 text-white text-xs font-bold disabled:opacity-50"
              >
                Xác nhận lưu lịch sử
              </button>
            </div>
          </div>
        )}

        {/* 5 Tabs chi tiết nhiệm vụ */}
        <div className="flex border-b border-slate-200 bg-white px-4 overflow-x-auto">
          {[
            { id: "roadmap", label: "Yêu cầu & Lộ trình", icon: ListChecks },
            { id: "review", label: "Kết quả & Nghiệm thu", icon: ShieldCheck },
            {
              id: "comments",
              label: `Trao đổi & Vướng mắc (${comments.length})`,
              icon: MessageSquare,
            },
            {
              id: "attachments",
              label: `Tệp đính kèm (${attachments.length})`,
              icon: Paperclip,
            },
            {
              id: "history",
              label: `Lịch sử xử lý (${auditLogs.length})`,
              icon: History,
            },
          ].map(item => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as any)}
                className={`py-3 px-3 text-xs font-bold border-b-2 transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  tab === item.id
                    ? "border-teal-200 text-teal-800"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            )
          })}
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-6 bg-slate-50/50">
          {loading ? (
            <div className="text-center py-12 text-slate-400 text-xs">
              Đang tải thông tin chi tiết nhiệm vụ...
            </div>
          ) : tab === "roadmap" ? (
            /* TAB 1: YÊU CẦU, SẢN PHẨM & LỘ TRÌNH THỰC HIỆN */
            <div className="space-y-5">
              {/* Thông tin người giao, người chịu trách nhiệm chính, người phối hợp, người duyệt */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-slate-500">Người giao việc: </span>
                  <strong className="text-slate-900">
                    {task.assignedBy?.fullName || "Ban Điều hành"}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Chịu trách nhiệm chính: </span>
                  <strong className="text-teal-800">
                    {task.assignedToUser?.fullName || task.assignedToRole}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Người duyệt nghiệm thu: </span>
                  <strong className="text-slate-900">
                    {(qaMeta?.reviewerUserId &&
                      userLookup.get(qaMeta.reviewerUserId)?.fullName) ||
                      task.assignedBy?.fullName ||
                      "Trưởng ban KT&ĐBCL"}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-500">Hạn thực hiện / Hạn duyệt: </span>
                  <strong className="text-slate-900">
                    {new Date(task.endDate).toLocaleDateString("vi-VN")}
                    {qaMeta?.reviewDueDate
                      ? ` • Duyệt: ${new Date(qaMeta.reviewDueDate).toLocaleDateString("vi-VN")}`
                      : ""}
                  </strong>
                </div>
              </div>

              {/* Yêu cầu, Sản phẩm đầu ra, Tiêu chí hoàn thành & Minh chứng cần nộp */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Yêu cầu, Sản phẩm & Tiêu chí Hoàn thành
                </h4>
                {task.description && (
                  <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-100">
                    {task.description}
                  </p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-teal-50/50 border border-teal-200">
                    <div className="font-bold text-teal-800 mb-1">Sản phẩm đầu ra</div>
                    <div className="text-slate-700">
                      {qaMeta?.deliverables || "Theo nội dung phiếu giao việc"}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-teal-50/50 border border-teal-100">
                    <div className="font-bold text-teal-900 mb-1">Tiêu chí hoàn thành</div>
                    <div className="text-slate-700">
                      {qaMeta?.completionCriteria || "Đầy đủ nội dung & đúng hạn"}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-amber-50/50 border border-amber-100">
                    <div className="font-bold text-amber-900 mb-1">Minh chứng cần nộp</div>
                    <div className="text-slate-700">
                      {qaMeta?.requiredEvidences || "Tệp đính kèm hoặc liên kết"}
                    </div>
                  </div>
                </div>
              </div>

              {/* Lộ trình thực hiện, Bước hiện tại, Bước tiếp theo & Checklist phụ thuộc */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    Lộ trình thực hiện & Tiến độ Checklist ({checklistStats?.completedSteps ?? 0}/{checklistStats?.totalSteps ?? 0} bước — {checklistStats?.percent ?? 0}%)
                  </h4>
                  <span className="text-[11px] font-semibold text-slate-500">
                    Tách biệt khỏi đánh giá chất lượng
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-sky-50 border border-sky-200">
                    <div className="text-[10px] font-bold uppercase text-sky-700">
                      Bước hiện tại
                    </div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {qaMeta?.currentStepLabel ||
                        WORKFLOW_STATUS_LABELS[currentWfStatus]}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-teal-50 border border-teal-200">
                    <div className="text-[10px] font-bold uppercase text-teal-800">
                      Bước tiếp theo
                    </div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {qaMeta?.nextStepLabel ||
                        (currentWfStatus === "COMPLETED"
                          ? "Đã hoàn tất toàn bộ quy trình"
                          : "Hoàn thiện bước hiện tại & gửi nghiệm thu")}
                    </div>
                  </div>
                </div>

                {checklistItems.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">
                    Nhiệm vụ này chưa chia nhỏ bước thực hiện (Checklist).
                  </p>
                ) : (
                  <div className="space-y-3 pt-1 tabular-nums">
                    {/* Thanh tiến độ lộ trình */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-semibold">
                        <span className="text-[#003B3A]">
                          Tiến độ hoàn thành lộ trình: {checklistStats.completedSteps}/
                          {checklistStats.totalSteps} bước
                        </span>
                        <span className="text-[#00736E] font-bold">
                          {checklistStats.percent}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#00A19A] transition-all duration-300"
                          style={{ width: `${checklistStats.percent}%` }}
                        />
                      </div>
                    </div>

                    {/* Timeline lộ trình trực quan */}
                    <div className="relative pl-4 space-y-2.5">
                      <div
                        aria-hidden="true"
                        className="absolute left-[15px] top-4 bottom-4 w-0.5 bg-[#E2E8F0]"
                      />
                      {(() => {
                        const firstActiveStepId = checklistItems.find((s: any) => {
                          if (s.completed) return false
                          const prereq = s.dependsOnStepId
                            ? checklistItems.find((p: any) => p.id === s.dependsOnStepId)
                            : null
                          return !(prereq && !prereq.completed)
                        })?.id

                        return checklistItems.map((step: any, idx: number) => {
                          const prereqIdx = step.dependsOnStepId
                            ? checklistItems.findIndex(
                                (s: any) => s.id === step.dependsOnStepId
                              )
                            : -1
                          const prerequisite =
                            prereqIdx >= 0 ? checklistItems[prereqIdx] : null
                          const isLocked = Boolean(
                            prerequisite && !prerequisite.completed
                          )
                          const isCurrentActive = step.id === firstActiveStepId
                          const stepAssigneeName =
                            step.assigneeName ||
                            (step.assigneeUserId
                              ? userLookup.get(step.assigneeUserId)?.fullName
                              : null)
                          const dueIso = step.dueDate
                            ? String(step.dueDate).slice(0, 10)
                            : null
                          const isStepOverdue = Boolean(
                            !step.completed && dueIso && dueIso < todayIsoDate
                          )
                          const isStepDueToday = Boolean(
                            !step.completed && dueIso && dueIso === todayIsoDate
                          )

                          return (
                            <div
                              key={step.id}
                              className="relative flex items-start gap-3"
                            >
                              {/* Timeline Node */}
                              <div
                                className={`relative z-10 mt-3 w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ring-4 ring-white ${
                                  step.completed
                                    ? "bg-[#059669] text-white"
                                    : isLocked
                                    ? "bg-slate-200 text-slate-500"
                                    : isCurrentActive
                                    ? "bg-[#003B3A] text-white ring-[#CCFBF1]"
                                    : "bg-white border-2 border-[#00A19A] text-[#00736E]"
                                }`}
                              >
                                {step.completed ? (
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                ) : isLocked ? (
                                  <Lock className="w-3 h-3" />
                                ) : (
                                  idx + 1
                                )}
                              </div>

                              {/* Step Card */}
                              <div
                                className={`flex-1 flex items-start justify-between gap-3 p-3 rounded-xl border text-xs transition-colors ${
                                  step.completed
                                    ? "bg-emerald-50/40 border-emerald-200"
                                    : isLocked
                                    ? "bg-slate-50 border-slate-200 opacity-80"
                                    : isCurrentActive
                                    ? "bg-[#F0FDFA]/50 border-[#00A19A]"
                                    : "bg-white border-[#E2E8F0] hover:border-teal-300"
                                }`}
                              >
                                <label className="flex items-start gap-2.5 cursor-pointer flex-1 min-w-0">
                                  <input
                                    type="checkbox"
                                    disabled={isLocked && !step.completed}
                                    checked={Boolean(step.completed)}
                                    onChange={e =>
                                      handleToggleStep(step.id, e.target.checked)
                                    }
                                    className="mt-0.5 rounded text-[#008B85] w-4 h-4 shrink-0"
                                  />
                                  <div className="min-w-0 space-y-1.5">
                                    <div
                                      className={`font-bold leading-snug ${
                                        step.completed
                                          ? "line-through text-slate-500"
                                          : "text-[#003B3A]"
                                      }`}
                                    >
                                      Bước {idx + 1}: {step.title}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                      {stepAssigneeName && (
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F0FDFA] text-[#00736E] border border-[#CCFBF1] font-semibold">
                                          <User className="w-3 h-3 shrink-0" />
                                          {stepAssigneeName}
                                        </span>
                                      )}

                                      {dueIso && (
                                        <span
                                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-semibold ${
                                            step.completed
                                              ? "bg-slate-50 text-slate-500 border-slate-200"
                                              : isStepOverdue
                                              ? "bg-rose-50 text-[#E11D48] border-rose-200"
                                              : isStepDueToday
                                              ? "bg-amber-50 text-[#D97706] border-amber-200"
                                              : "bg-slate-50 text-slate-700 border-slate-200"
                                          }`}
                                        >
                                          <Calendar className="w-3 h-3 shrink-0" />
                                          Hạn: {formatStepDateVi(dueIso)}
                                          {isStepOverdue && " · Quá hạn"}
                                          {isStepDueToday && " · Hôm nay"}
                                        </span>
                                      )}

                                      {prerequisite && (
                                        <span
                                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-semibold ${
                                            prerequisite.completed
                                              ? "bg-emerald-50 text-[#059669] border-emerald-200"
                                              : "bg-amber-50 text-[#D97706] border-amber-200"
                                          }`}
                                        >
                                          <Link2 className="w-3 h-3 shrink-0" />
                                          Phụ thuộc Bước {prereqIdx + 1}{" "}
                                          {prerequisite.completed
                                            ? "(Đã xong)"
                                            : "(Chưa xong)"}
                                        </span>
                                      )}

                                      {step.completed && step.completedAt && (
                                        <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-medium">
                                          <Clock className="w-3 h-3 shrink-0" />
                                          Xong lúc {formatStepDateVi(step.completedAt)}
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </label>

                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                                    step.completed
                                      ? "bg-emerald-100 text-[#059669]"
                                      : isLocked
                                      ? "bg-slate-200 text-slate-600"
                                      : isCurrentActive
                                      ? "bg-[#003B3A] text-white"
                                      : "bg-slate-100 text-slate-600"
                                  }`}
                                >
                                  {step.completed
                                    ? "Đã xong"
                                    : isLocked
                                    ? `Chờ Bước ${prereqIdx + 1}`
                                    : isCurrentActive
                                    ? "Đang thực hiện"
                                    : "Chưa xong"}
                                </span>
                              </div>
                            </div>
                          )
                        })
                      })()}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : tab === "review" ? (
            /* TAB 2: KẾT QUẢ, MINH CHỨNG & NGHIỆM THU (TÁCH TIẾN ĐỘ CHECKLIST KHỎI CHẤT LƯỢNG KẾT QUẢ) */
            <div className="space-y-5">
              {/* Phần dành cho Người thực hiện nộp kết quả & minh chứng */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                  Báo cáo Kết quả thực hiện & Liên kết Minh chứng
                </h4>
                <textarea
                  rows={3}
                  value={resultSummaryInput}
                  onChange={e => setResultSummaryInput(e.target.value)}
                  placeholder="Tóm tắt sản phẩm đã hoàn thành, số liệu chính hoặc ghi chú trình duyệt..."
                  className="w-full p-3 rounded-xl border border-slate-300 text-xs"
                />

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Liên kết hồ sơ / Minh chứng đính kèm ({evidenceLinksInput.length})
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newEvidenceUrl}
                      onChange={e => setNewEvidenceUrl(e.target.value)}
                      placeholder="Dán URL minh chứng (Google Drive, OneDrive, đường dẫn hồ sơ SSM...)"
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleAddEvidenceLink}
                      className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Thêm link
                    </button>
                  </div>

                  {evidenceLinksInput.length > 0 && (
                    <div className="mt-2 space-y-1.5">
                      {evidenceLinksInput.map((lnk, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                        >
                          <a
                            href={lnk}
                            target="_blank"
                            rel="noreferrer"
                            className="text-teal-800 hover:underline truncate inline-flex items-center gap-1"
                          >
                            <Link2 className="w-3.5 h-3.5 shrink-0" />
                            {lnk}
                          </a>
                          <button
                            type="button"
                            onClick={() =>
                              setEvidenceLinksInput(prev =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                            className="text-slate-400 hover:text-rose-600"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                  {qaMeta?.requiresApproval === false && (
                    <button
                      type="button"
                      disabled={transitioning}
                      onClick={() => {
                        if (newEvidenceUrl.trim()) {
                          setEvidenceLinksInput(prev => [...prev, newEvidenceUrl.trim()])
                          setNewEvidenceUrl("")
                        }
                        handleTransition("COMPLETED")
                      }}
                      className="px-4 py-2 rounded-xl bg-[#059669] hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      Lưu kết quả & Xác nhận hoàn thành tiến độ
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={transitioning}
                    onClick={() => {
                      if (newEvidenceUrl.trim()) {
                        setEvidenceLinksInput(prev => [...prev, newEvidenceUrl.trim()])
                        setNewEvidenceUrl("")
                      }
                      handleTransition("PENDING_REVIEW")
                    }}
                    className="px-4 py-2 rounded-xl bg-[#003B3A] hover:bg-[#004D47] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    Lưu kết quả & Gửi duyệt hoàn thành (Báo mail)
                  </button>
                </div>
              </div>

              {/* Phần dành cho Người duyệt nghiệm thu kết quả */}
              <div className="bg-teal-50/50 p-4 rounded-xl border border-teal-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-teal-800">
                    Đánh giá Chất lượng & Nghiệm thu (Dành cho Người duyệt)
                  </h4>
                  <span className="text-[11px] font-bold text-teal-800">
                    Đã gửi duyệt KHÔNG đồng nghĩa đã hoàn thành
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Xếp loại chất lượng sản phẩm (Độc lập với % checklist)
                    </label>
                    <select
                      value={reviewRatingInput}
                      onChange={e => setReviewRatingInput(e.target.value as any)}
                      disabled={!isReviewerOrManager}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
                    >
                      <option value="XUAT_SAC">Xuất sắc — Vượt tiêu chí nghiệm thu</option>
                      <option value="DAT_CHUAN">Đạt chuẩn — Đáp ứng đầy đủ tiêu chí</option>
                      <option value="CAN_BO_SUNG">Cần bổ sung — Chưa đạt yêu cầu</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Trạng thái nghiệm thu hiện tại
                    </label>
                    <div className="px-3 py-2 rounded-xl bg-white border border-slate-200 font-bold text-slate-800">
                      {WORKFLOW_STATUS_LABELS[currentWfStatus]}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nhận xét nghiệm thu / Yêu cầu chỉnh sửa của Người duyệt
                  </label>
                  <textarea
                    rows={2}
                    disabled={!isReviewerOrManager}
                    value={reviewCommentInput}
                    onChange={e => setReviewCommentInput(e.target.value)}
                    placeholder="Nhập ý kiến đánh giá chất lượng chuyên môn hoặc nội dung yêu cầu bổ sung..."
                    className="w-full p-3 rounded-xl border border-slate-300 bg-white text-xs"
                  />
                </div>

                {isReviewerOrManager && (
                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      disabled={transitioning}
                      onClick={() => {
                        if (!reviewCommentInput.trim()) {
                          notify("Vui lòng nhập nội dung cần bổ sung vào ô Nhận xét.")
                          return
                        }
                        handleTransition("NEEDS_REVISION", reviewCommentInput)
                      }}
                      className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Yêu cầu bổ sung
                    </button>
                    <button
                      type="button"
                      disabled={transitioning}
                      onClick={() => handleTransition("COMPLETED", reviewCommentInput)}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold cursor-pointer"
                    >
                      Phê duyệt Hoàn thành
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : tab === "comments" ? (
            /* TAB 3: TRAO ĐỔI, VƯỚNG MẮC & YÊU CẦU HỖ TRỢ */
            <div className="space-y-4">
              {comments.length === 0 ? (
                <div className="text-center py-10 text-slate-400">
                  <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p className="text-xs font-medium">
                    Chưa có trao đổi hay báo cáo vướng mắc nào.
                  </p>
                </div>
              ) : (
                comments.map(c => {
                  const isMe = c.user.id === currentUserId
                  const isBlocker = c.commentType === "BLOCKER"
                  const isResolved = c.actionStatus === "RESOLVED"
                  return (
                    <div
                      key={c.id}
                      className={`p-3.5 rounded-xl border text-xs ${
                        isBlocker
                          ? "bg-rose-50/70 border-rose-200"
                          : isMe
                          ? "bg-teal-50/60 border-teal-200"
                          : "bg-white border-slate-200"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">
                            {c.user.fullName}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {formatTime(c.createdAt)}
                          </span>
                          {isBlocker && (
                            <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                              VƯỚNG MẮC
                            </span>
                          )}
                        </div>
                        {(isMe || isAdmin) && (
                          <button
                            onClick={() => handleDeleteComment(c.id)}
                            className="text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <p className="text-slate-700 whitespace-pre-wrap">{c.content}</p>
                      {isBlocker && (
                        <div className="mt-2 pt-2 border-t border-rose-200/60 flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-rose-800">
                            Trạng thái:{" "}
                            {isResolved ? "Đã tháo gỡ" : "Đang chờ tháo gỡ"}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              handleToggleActionStatus(c.id, c.actionStatus)
                            }
                            className="px-2.5 py-1 rounded bg-white border border-rose-300 text-[11px] font-bold text-rose-700 cursor-pointer"
                          >
                            {isResolved
                              ? "Mở lại vướng mắc"
                              : "Đánh dấu Đã giải quyết"}
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })
              )}
              <div ref={commentsEndRef} />
            </div>
          ) : tab === "attachments" ? (
            /* TAB 4: TỆP ĐÍNH KÈM MINH CHỨNG */
            <div className="space-y-4">
              <div>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="w-full py-3 border-2 border-dashed border-teal-200 hover:border-teal-200 bg-teal-50/40 text-teal-800 font-bold rounded-xl text-xs flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Paperclip className="w-4 h-4" />
                  {uploading
                    ? "Đang tải tệp lên..."
                    : "Tải lên tệp sản phẩm / minh chứng (Tối đa 4MB)"}
                </button>
              </div>
              {attachments.map(a => {
                const IconComponent = getFileIcon(a.contentType)
                return (
                  <div
                    key={a.id}
                    className="flex items-center justify-between p-3 bg-white rounded-xl border border-slate-200 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <IconComponent className="w-5 h-5 text-teal-800 shrink-0" />
                      <div className="truncate">
                        <div className="font-bold text-slate-800 truncate">
                          {a.fileName}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {formatSize(a.fileSize)} • {a.user?.fullName}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <a
                        href={a.fileData}
                        download={a.fileName}
                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-teal-50 text-slate-700"
                      >
                        <Download className="w-4 h-4" />
                      </a>
                      {(a.user?.id === currentUserId || isAdmin) && (
                        <button
                          type="button"
                          onClick={() => handleDeleteAttachment(a.id)}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-500 hover:text-rose-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            /* TAB 5: LỊCH SỬ XỬ LÝ (AUDIT LOGS — ĐỔI NGƯỜI, ĐỔI HẠN, DUYỆT, HỦY, MỞ LẠI) */
            <div className="space-y-3">
              <div className="text-xs text-slate-500 mb-2">
                Mọi thao tác phát hành, đổi người phụ trách, đổi hạn, gửi duyệt, phê duyệt, tạm dừng, hủy và mở lại đều được ghi vết bất biến.
              </div>
              {auditLogs.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400 bg-white rounded-xl border border-slate-200">
                  Chưa có bản ghi lịch sử chuyển trạng thái nâng cao.
                </div>
              ) : (
                auditLogs.map(log => (
                  <div
                    key={log.id}
                    className="p-3.5 rounded-xl bg-white border border-slate-200 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-slate-900">
                        {log.actorName} ({log.actorRole})
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {new Date(log.createdAt).toLocaleString("vi-VN")}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-teal-800 font-bold">
                      <span>Hành động: {log.action}</span>
                      {log.fromStatus && log.toStatus && (
                        <span>
                          ({log.fromStatus} &rarr; {log.toStatus})
                        </span>
                      )}
                    </div>
                    {log.reason && (
                      <p className="text-slate-600 bg-slate-50 p-2 rounded border border-slate-100">
                        Lý do / Ghi chú: {log.reason}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer nhập trao đổi nhanh khi ở tab comments */}
        {tab === "comments" && (
          <div className="p-3.5 bg-white border-t border-slate-200">
            <div className="flex items-center gap-1.5 mb-2 overflow-x-auto">
              {COMMENT_TYPES.map(ct => {
                const Icon = ct.icon
                const active = commentType === ct.value
                return (
                  <button
                    key={ct.value}
                    type="button"
                    onClick={() => setCommentType(ct.value)}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      active
                        ? "bg-teal-500 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    {ct.label}
                  </button>
                )
              })}
            </div>
            <form onSubmit={handleSendComment} className="flex gap-2">
              <textarea
                ref={textareaRef}
                value={newComment}
                onChange={e => setNewComment(e.target.value)}
                placeholder={
                  commentType === "BLOCKER"
                    ? "Mô tả rõ vướng mắc cần lãnh đạo tháo gỡ..."
                    : "Nhập nội dung trao đổi..."
                }
                rows={1}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs resize-none"
              />
              <button
                type="submit"
                disabled={!newComment.trim() || sending}
                className="px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  )
}
