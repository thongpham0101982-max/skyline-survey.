"use client"

import React, { useState, useEffect, useRef } from "react"
import {
  X,
  Users,
  UserCheck,
  UsersRound,
  Repeat,
  Plus,
  Trash2,
  CheckSquare,
  Calendar,
  FileCheck2,
  Link2,
  Layers,
  AlertCircle,
  ArrowUp,
  ArrowDown,
  Pencil,
  Check,
  User,
  Paperclip,
  Upload,
  FileText,
  Download,
} from "lucide-react"
import type {
  AssignmentMode,
  ChecklistStepItem,
  WorkspaceCardKey,
} from "@/lib/qa-workspace/types"
import { DEFAULT_WORKSPACE_CARDS } from "@/lib/qa-workspace/workflowEngine"
import { createQaWorkspaceTask, updateQaWorkspaceTask } from "../qa_workspace_actions"
import {
  addTaskAttachment,
  deleteTaskAttachment,
  getTaskDetails,
} from "../collab_actions"
import { POSITION_NAME_BY_CODE } from "@/lib/qa-workspace/positionRaciParser"
import type { PositionCatalogBundle } from "./PositionTasksView"
import type { PositionTaskTemplateRecord } from "@/lib/qa-workspace/positionRaciSchema"
import { DateInput } from "@/components/ui/date-input"

interface TaskAssignmentModalProps {
  isOpen: boolean
  onClose: () => void
  onSuccess: (result?: { emailsSentCount?: number; createdCount?: number; isDraft?: boolean }) => void
  editingTask?: any | null
  presetDraft?: {
    title?: string
    description?: string
    category?: string
    taskGroupId?: string | null
    workspaceCardKey?: WorkspaceCardKey | null
    assignmentMode?: AssignmentMode
    assignedToUserId?: string | null
    assignedToUserIds?: string[]
    collaboratorUserIds?: string[]
    reviewerUserId?: string | null
    startDate?: string
    endDate?: string
    reviewDueDate?: string | null
    priority?: "LOW" | "MEDIUM" | "HIGH" | "URGENT"
    deliverables?: string
    completionCriteria?: string
    requiredEvidences?: string
    checklistSteps?: ChecklistStepItem[]
    scopeSubject?: string | null
    scopeGradeLevel?: string | null
    sourceModule?: string | null
    sourceRecordId?: string | null
    sourceUrl?: string | null
    templateId?: string | null
    selectedPositionCode?: string | null
  } | null
  taskGroups: any[]
  dbCategories: any[]
  allStaffUsers: any[]
  years: any[]
  campuses: any[]
  defaultDepartment?: string
  departments?: any[]
  positionCatalog?: PositionCatalogBundle
}

export function TaskAssignmentModal({
  isOpen,
  onClose,
  onSuccess,
  editingTask,
  presetDraft,
  taskGroups,
  dbCategories,
  allStaffUsers,
  years,
  campuses,
  defaultDepartment = "KT&ĐBCL",
  departments = [],
  positionCatalog,
}: TaskAssignmentModalProps) {
  const todayStr = new Date().toISOString().slice(0, 10)
  const nextWeekStr = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10)

  const [assignmentMode, setAssignmentMode] = useState<AssignmentMode>("INDIVIDUAL")
  const [selectedDeptFilter, setSelectedDeptFilter] = useState<string>(defaultDepartment || "KT&ĐBCL")
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [category, setCategory] = useState("Khảo thí & Kiểm tra định kỳ")
  const [workspaceCardKey, setWorkspaceCardKey] = useState<WorkspaceCardKey>("KHAO_THI")
  const [taskGroupId, setTaskGroupId] = useState<string>("")

  const [assignedToUserId, setAssignedToUserId] = useState<string>("")
  const [multiAssigneeIds, setMultiAssigneeIds] = useState<string[]>([])
  const [collaboratorUserIds, setCollaboratorUserIds] = useState<string[]>([])
  const [reviewerUserId, setReviewerUserId] = useState<string>("")

  const [startDate, setStartDate] = useState(todayStr)
  const [endDate, setEndDate] = useState(nextWeekStr)
  const [reviewDueDate, setReviewDueDate] = useState("")
  const [priority, setPriority] = useState<"LOW" | "MEDIUM" | "HIGH" | "URGENT">("MEDIUM")
  const [requiresApproval, setRequiresApproval] = useState(true)
  const [saveAsDraft, setSaveAsDraft] = useState(false)
  const [sendEmailNotification, setSendEmailNotification] = useState(true)

  const [deliverables, setDeliverables] = useState("")
  const [completionCriteria, setCompletionCriteria] = useState("")
  const [requiredEvidences, setRequiredEvidences] = useState("")

  // Checklist steps & step dependency
  const [checklistSteps, setChecklistSteps] = useState<ChecklistStepItem[]>([])
  const [newStepTitle, setNewStepTitle] = useState("")
  const [newStepAssigneeId, setNewStepAssigneeId] = useState("")
  const [newStepDueDate, setNewStepDueDate] = useState("")
  const [newStepDependsOn, setNewStepDependsOn] = useState("")

  // Inline edit state for a checklist step
  const [editingStepId, setEditingStepId] = useState<string | null>(null)
  const [editStepTitle, setEditStepTitle] = useState("")
  const [editStepAssigneeId, setEditStepAssigneeId] = useState("")
  const [editStepDueDate, setEditStepDueDate] = useState("")
  const [editStepDependsOn, setEditStepDependsOn] = useState("")

  // Recurrence config
  const [recurrenceFreq, setRecurrenceFreq] = useState<"WEEKLY" | "MONTHLY">("WEEKLY")
  const [recurrenceDayOfWeek, setRecurrenceDayOfWeek] = useState<number>(1) // Thứ Hai
  const [recurrenceDayOfMonth, setRecurrenceDayOfMonth] = useState<number>(1)

  // Scope fields
  const [academicYearId, setAcademicYearId] = useState<string>(years[0]?.id || "")
  const [scopeCampusId, setScopeCampusId] = useState<string>("")
  const [scopeGradeLevel, setScopeGradeLevel] = useState<string>("")
  const [scopeClassId, setScopeClassId] = useState<string>("")
  const [scopeSubject, setScopeSubject] = useState<string>("")
  const [scopeSurveyPeriod, setScopeSurveyPeriod] = useState<string>("")
  const [sourceModule, setSourceModule] = useState<string>("")
  const [sourceRecordId, setSourceRecordId] = useState<string>("")
  const [sourceUrl, setSourceUrl] = useState<string>("")

  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // File attachments (pending uploads + existing attachments when editing)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [pendingFiles, setPendingFiles] = useState<
    Array<{
      tempId: string
      fileName: string
      fileData: string
      fileSize: number
      contentType: string
    }>
  >([])
  const [existingAttachments, setExistingAttachments] = useState<any[]>([])
  const [loadingAttachments, setLoadingAttachments] = useState(false)
  const [isDraggingFile, setIsDraggingFile] = useState(false)
  const [attachmentError, setAttachmentError] = useState<string | null>(null)

  // Position & RACI Template selection state
  const [selectedPositionCode, setSelectedPositionCode] = useState<string>("")
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("")

  const activeRaciTemplates = React.useMemo(() => {
    const list = (positionCatalog?.templates || []).filter((t) => t.isActive)
    if (!selectedPositionCode) return list
    return list.filter((t) => t.rPositions.includes(selectedPositionCode))
  }, [positionCatalog?.templates, selectedPositionCode])

  // Danh mục nghiệp vụ: lấy đúng theo Nhiệm vụ theo vị trí đã được gán cho nhân sự / vị trí / nhóm đang chọn
  const positionBoundCategoryTemplates = React.useMemo(() => {
    const allActive = (positionCatalog?.templates || []).filter((t) => t.isActive)
    if (allActive.length === 0) return []

    // 1. Ưu tiên theo vị trí đang chọn
    if (selectedPositionCode) {
      return allActive.filter((t) => t.rPositions.includes(selectedPositionCode))
    }

    // 2. Theo vị trí đã được gán của nhân sự phụ trách (hoặc điều phối viên nhóm)
    const targetStaffId =
      assignedToUserId ||
      (assignmentMode === "GROUP"
        ? taskGroups.find((g) => g.id === taskGroupId)?.leaderUserId || ""
        : "")
    if (targetStaffId && positionCatalog?.staffMappings?.length) {
      const staffPosCodes = Array.from(
        new Set(
          positionCatalog.staffMappings
            .filter((sm) => sm.userId === targetStaffId)
            .map((sm) => sm.positionCode)
        )
      )
      if (staffPosCodes.length > 0) {
        const matched = allActive.filter((t) =>
          t.rPositions.some((rc) => staffPosCodes.includes(rc))
        )
        if (matched.length > 0) return matched
      }
    }

    // 3. Theo nhóm nhân sự chuyên môn đang chọn
    if (taskGroupId && positionCatalog?.positions?.length) {
      const grp = taskGroups.find((g) => g.id === taskGroupId)
      if (grp?.name) {
        const gNorm = String(grp.name).trim().toLowerCase()
        const grpPosCodes = positionCatalog.positions
          .filter((p) => String(p.taskGroupName || "").trim().toLowerCase() === gNorm)
          .map((p) => p.positionCode)
        if (grpPosCodes.length > 0) {
          const matched = allActive.filter((t) =>
            t.rPositions.some((rc) => grpPosCodes.includes(rc))
          )
          if (matched.length > 0) return matched
        }
      }
    }

    return allActive
  }, [
    positionCatalog?.templates,
    positionCatalog?.staffMappings,
    positionCatalog?.positions,
    selectedPositionCode,
    assignmentMode,
    assignedToUserId,
    taskGroupId,
    taskGroups,
  ])

  const selectedTemplateObj: PositionTaskTemplateRecord | null = React.useMemo(() => {
    if (!selectedTemplateId) return null
    return (positionCatalog?.templates || []).find((t) => t.id === selectedTemplateId) || null
  }, [positionCatalog?.templates, selectedTemplateId])

  const applyTemplateToForm = (tpl: PositionTaskTemplateRecord, posCode?: string | null) => {
    setSelectedTemplateId(tpl.id)
    if (posCode) setSelectedPositionCode(posCode)
    setCategory(`RACI ${tpl.itemCode}`)
    setTitle(tpl.title)
    const descParts = [
      `Nhiệm vụ chính: ${tpl.mainTask}`,
      `Nhiệm vụ chi tiết: ${tpl.detailTask}`,
      tpl.kpiTarget ? `KPI cụ thể: ${tpl.kpiTarget}` : "",
      tpl.adminNote ? `Lưu ý quản trị: ${tpl.adminNote}` : "",
    ].filter(Boolean)
    setDescription(descParts.join("\n"))
    setDeliverables(tpl.deliverables || "")
    setCompletionCriteria(tpl.completionCriteria || "")

    // Match task group by position's taskGroupName
    const primaryPosCode = posCode || tpl.rPositions[0]
    const posDef = (positionCatalog?.positions || []).find(
      (p) => p.positionCode === primaryPosCode
    )
    if (posDef) {
      const matchedGrp = taskGroups.find(
        (g) => String(g.name || "").toLowerCase() === posDef.taskGroupName.toLowerCase()
      )
      if (matchedGrp) setTaskGroupId(matchedGrp.id)
    }

    // Suggest assignee(s) from position staff mappings
    const staffMappings = positionCatalog?.staffMappings || []
    const primaryCandidates = staffMappings.filter((s) => s.positionCode === primaryPosCode)
    const leadUser =
      primaryCandidates.find((s) => s.isPrimary)?.userId || primaryCandidates[0]?.userId || ""
    if (leadUser) setAssignedToUserId(leadUser)

    // Multi-R joint task (e.g. 4.6.2: VT250 + VT303) -> 1 unified task, suggest other R staff as collaborators
    if (tpl.rPositions.length > 1) {
      setAssignmentMode("INDIVIDUAL")
      const otherRPositions = tpl.rPositions.filter((c) => c !== primaryPosCode)
      const coStaffIds = staffMappings
        .filter((s) => otherRPositions.includes(s.positionCode) && s.userId !== leadUser)
        .map((s) => s.userId)
      if (coStaffIds.length > 0) {
        setCollaboratorUserIds(Array.from(new Set(coStaffIds)))
      }
    }
  }

  useEffect(() => {
    if (!isOpen) return
    setErrorMsg(null)

    if (editingTask) {
      const meta = editingTask.qaMeta || {}
      setAssignmentMode(meta.assignmentMode || "INDIVIDUAL")
      setTitle(editingTask.title || "")
      setDescription(editingTask.description || "")
      setCategory(editingTask.category || "Khảo thí")
      const existingTplId =
        meta?.scopeMeta?.templateId || meta?.scopeMeta?.templateSnapshot?.templateId || ""
      const existingItemCode =
        meta?.scopeMeta?.templateItemCode ||
        meta?.scopeMeta?.templateSnapshot?.itemCode ||
        (String(editingTask.category || "").match(/^RACI\s+(\d+(?:\.\d+)+)$/i)?.[1] || "")
      const existingPosCode =
        meta?.scopeMeta?.templateSnapshot?.selectedPositionCode ||
        (Array.isArray(meta?.scopeMeta?.positionCodes) ? meta.scopeMeta.positionCodes[0] : "") ||
        ""
      if (existingTplId) {
        setSelectedTemplateId(existingTplId)
      } else if (existingItemCode && positionCatalog?.templates) {
        const matchedTpl = positionCatalog.templates.find((t) => t.itemCode === existingItemCode)
        setSelectedTemplateId(matchedTpl?.id || "")
      } else {
        setSelectedTemplateId("")
      }
      setSelectedPositionCode(existingPosCode)
      setWorkspaceCardKey(meta.workspaceCardKey || "KHAO_THI")
      setTaskGroupId(editingTask.taskGroupId || "")
      setAssignedToUserId(editingTask.assignedToUserId || "")
      setCollaboratorUserIds(meta.collaboratorUserIds || [])
      setReviewerUserId(meta.reviewerUserId || "")
      setStartDate(
        editingTask.startDate
          ? new Date(editingTask.startDate).toISOString().slice(0, 10)
          : todayStr
      )
      setEndDate(
        editingTask.endDate
          ? new Date(editingTask.endDate).toISOString().slice(0, 10)
          : nextWeekStr
      )
      setReviewDueDate(
        meta.reviewDueDate ? String(meta.reviewDueDate).slice(0, 10) : ""
      )
      setPriority((editingTask.priority as any) || "MEDIUM")
      setRequiresApproval(meta.requiresApproval !== false)
      setSaveAsDraft(meta.workflowStatus === "DRAFT")
      setSendEmailNotification(false)
      setDeliverables(meta.deliverables || "")
      setCompletionCriteria(meta.completionCriteria || "")
      setRequiredEvidences(meta.requiredEvidences || "")
      const rawSteps: ChecklistStepItem[] = Array.isArray(meta.checklist)
        ? meta.checklist
        : Array.isArray(meta.checklistJson)
        ? meta.checklistJson
        : []
      setChecklistSteps(
        [...rawSteps].sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      )
      setNewStepTitle("")
      setNewStepAssigneeId("")
      setNewStepDueDate("")
      setNewStepDependsOn("")
      setEditingStepId(null)
      setAcademicYearId(editingTask.academicYearId || years[0]?.id || "")
      setScopeCampusId(meta.scopeCampusId || "")
      setScopeGradeLevel(meta.scopeGradeLevel || "")
      setScopeClassId(meta.scopeClassId || "")
      setScopeSubject(meta.scopeSubject || "")
      setScopeSurveyPeriod(meta.scopeSurveyPeriod || "")
      setSourceModule(meta.sourceModule || "")
      setSourceRecordId(meta.sourceRecordId || "")
      setSourceUrl(meta.sourceUrl || "")
    } else if (presetDraft) {
      setAssignmentMode(presetDraft.assignmentMode || "INDIVIDUAL")
      setTitle(presetDraft.title || "")
      setDescription(presetDraft.description || "")
      setCategory(presetDraft.category || dbCategories[0]?.name || "Khảo thí")
      setWorkspaceCardKey(presetDraft.workspaceCardKey || "KHAO_THI")
      setTaskGroupId(presetDraft.taskGroupId || "")
      setAssignedToUserId(presetDraft.assignedToUserId || "")
      setMultiAssigneeIds(presetDraft.assignedToUserIds || [])
      setCollaboratorUserIds(presetDraft.collaboratorUserIds || [])
      setReviewerUserId(presetDraft.reviewerUserId || "")
      setStartDate(presetDraft.startDate ? presetDraft.startDate.slice(0, 10) : todayStr)
      setEndDate(presetDraft.endDate ? presetDraft.endDate.slice(0, 10) : nextWeekStr)
      setReviewDueDate(presetDraft.reviewDueDate ? presetDraft.reviewDueDate.slice(0, 10) : "")
      setPriority(presetDraft.priority || "MEDIUM")
      setDeliverables(presetDraft.deliverables || "")
      setCompletionCriteria(presetDraft.completionCriteria || "")
      setRequiredEvidences(presetDraft.requiredEvidences || "")
      setChecklistSteps(presetDraft.checklistSteps || [])
      setScopeGradeLevel(presetDraft.scopeGradeLevel || "")
      setScopeSubject(presetDraft.scopeSubject || "")
      setSourceModule(presetDraft.sourceModule || "")
      setSourceRecordId(presetDraft.sourceRecordId || "")
      setSourceUrl(presetDraft.sourceUrl || "")
      if (presetDraft.templateId && positionCatalog?.templates) {
        const foundTpl = positionCatalog.templates.find((t) => t.id === presetDraft.templateId)
        if (foundTpl) {
          applyTemplateToForm(foundTpl, presetDraft.selectedPositionCode || foundTpl.rPositions[0])
        }
      } else {
        setSelectedPositionCode(presetDraft.selectedPositionCode || "")
        setSelectedTemplateId("")
      }
    } else {
      setSelectedPositionCode("")
      setSelectedTemplateId("")
      setAssignmentMode("INDIVIDUAL")
      setTitle("")
      setDescription("")
      setCategory("")
      setWorkspaceCardKey("KHAO_THI")
      setTaskGroupId(taskGroups[0]?.id || "")
      setAssignedToUserId("")
      setMultiAssigneeIds([])
      setCollaboratorUserIds([])
      setReviewerUserId("")
      setStartDate(todayStr)
      setEndDate(nextWeekStr)
      setReviewDueDate("")
      setPriority("MEDIUM")
      setRequiresApproval(true)
      setSaveAsDraft(false)
      setSendEmailNotification(true)
      setDeliverables("")
      setCompletionCriteria("")
      setRequiredEvidences("")
      setChecklistSteps([])
      setNewStepTitle("")
      setNewStepAssigneeId("")
      setNewStepDueDate("")
      setNewStepDependsOn("")
      setEditingStepId(null)
    }

    // Reset pending attachments & load existing attachments when editing
    setPendingFiles([])
    setAttachmentError(null)
    setIsDraggingFile(false)
    if (editingTask?.id) {
      let cancelled = false
      setLoadingAttachments(true)
      getTaskDetails(editingTask.id)
        .then(res => {
          if (!cancelled && res?.success && Array.isArray(res.attachments)) {
            setExistingAttachments(res.attachments)
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setLoadingAttachments(false)
        })
      return () => {
        cancelled = true
      }
    } else {
      setExistingAttachments([])
      setLoadingAttachments(false)
    }
  }, [isOpen, editingTask, presetDraft, dbCategories, taskGroups, years, todayStr, nextWeekStr])

  // Auto-select group coordinator when mode = GROUP and group changes
  useEffect(() => {
    if (assignmentMode === "GROUP" && taskGroupId) {
      const grp = taskGroups.find(g => g.id === taskGroupId)
      if (grp?.leaderUserId && !assignedToUserId) {
        setAssignedToUserId(grp.leaderUserId)
      }
    }
  }, [assignmentMode, taskGroupId, taskGroups, assignedToUserId])

  const staffPool = React.useMemo(() => {
    const stepAssigneeIds = new Set(
      checklistSteps.map(s => s.assigneeUserId).filter(Boolean) as string[]
    )
    const filtered = allStaffUsers.filter(u => {
      if (!selectedDeptFilter || selectedDeptFilter === "ALL") return true
      if (
        u.id === assignedToUserId ||
        u.id === reviewerUserId ||
        multiAssigneeIds.includes(u.id) ||
        collaboratorUserIds.includes(u.id) ||
        stepAssigneeIds.has(u.id)
      ) {
        return true
      }
      const dRel = u?.teacher?.departmentRel
      const uName = dRel?.name || ""
      const uCode = dRel?.code || ""
      const uDiv = dRel?.divisionCode || ""
      if (
        selectedDeptFilter === "KT&ĐBCL" ||
        selectedDeptFilter === "KT-ĐBCL" ||
        selectedDeptFilter === "KT_DBCL"
      ) {
        return (
          uName === "KT&ĐBCL" ||
          uCode === "KT-ĐBCL" ||
          uCode === "KT&ĐBCL" ||
          uDiv === "BAN_KT_DBCL"
        )
      }
      return (
        uName === selectedDeptFilter ||
        uCode === selectedDeptFilter ||
        uDiv === selectedDeptFilter
      )
    })
    return filtered.length > 0 ? filtered : allStaffUsers
  }, [
    allStaffUsers,
    selectedDeptFilter,
    assignedToUserId,
    reviewerUserId,
    multiAssigneeIds,
    collaboratorUserIds,
    checklistSteps,
  ])

  if (!isOpen) return null

  const formatStepDateVi = (iso?: string | null) => {
    if (!iso) return ""
    const parts = String(iso).slice(0, 10).split("-")
    if (parts.length !== 3) return iso
    return `${parts[2]}/${parts[1]}/${parts[0]}`
  }

  const resolveStaffName = (uid?: string | null) => {
    if (!uid) return null
    return allStaffUsers.find(u => u.id === uid)?.fullName || null
  }

  const handleAddChecklistStep = () => {
    if (!newStepTitle.trim()) return
    const assigneeId = newStepAssigneeId || null
    const nextStep: ChecklistStepItem = {
      id: `step_${Date.now()}_${checklistSteps.length + 1}`,
      title: newStepTitle.trim(),
      assigneeUserId: assigneeId,
      assigneeName: resolveStaffName(assigneeId),
      dueDate: newStepDueDate || null,
      completed: false,
      dependsOnStepId: newStepDependsOn || null,
      order: checklistSteps.length + 1,
    }
    setChecklistSteps(prev => [...prev, nextStep])
    setNewStepTitle("")
    setNewStepAssigneeId("")
    setNewStepDueDate("")
    setNewStepDependsOn("")
  }

  const handleRemoveChecklistStep = (stepId: string) => {
    if (editingStepId === stepId) setEditingStepId(null)
    setChecklistSteps(prev =>
      prev
        .filter(s => s.id !== stepId)
        .map((s, idx) => ({
          ...s,
          order: idx + 1,
          dependsOnStepId: s.dependsOnStepId === stepId ? null : s.dependsOnStepId,
        }))
    )
  }

  const handleMoveChecklistStep = (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction
    if (targetIdx < 0 || targetIdx >= checklistSteps.length) return
    setChecklistSteps(prev => {
      const next = [...prev]
      const [moved] = next.splice(index, 1)
      next.splice(targetIdx, 0, moved)
      return next.map((s, idx) => ({ ...s, order: idx + 1 }))
    })
  }

  const startEditingStep = (step: ChecklistStepItem) => {
    setEditingStepId(step.id)
    setEditStepTitle(step.title)
    setEditStepAssigneeId(step.assigneeUserId || "")
    setEditStepDueDate(step.dueDate ? String(step.dueDate).slice(0, 10) : "")
    setEditStepDependsOn(step.dependsOnStepId || "")
  }

  const handleSaveEditStep = () => {
    if (!editingStepId || !editStepTitle.trim()) return
    const assigneeId = editStepAssigneeId || null
    setChecklistSteps(prev =>
      prev.map((s, idx) =>
        s.id === editingStepId
          ? {
              ...s,
              title: editStepTitle.trim(),
              assigneeUserId: assigneeId,
              assigneeName: resolveStaffName(assigneeId),
              dueDate: editStepDueDate || null,
              dependsOnStepId: editStepDependsOn || null,
              order: idx + 1,
            }
          : s
      )
    )
    setEditingStepId(null)
  }

  const cancelEditStep = () => {
    setEditingStepId(null)
  }

  const formatFileSize = (bytes: number) => {
    if (!bytes || bytes < 1024) return `${bytes || 0} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  }

  const readFilesToPending = (fileList: FileList | File[]) => {
    const files = Array.from(fileList || [])
    if (files.length === 0) return
    setAttachmentError(null)

    const oversized: string[] = []
    files.forEach(file => {
      if (file.size > 4 * 1024 * 1024) {
        oversized.push(file.name)
        return
      }
      const reader = new FileReader()
      reader.onload = event => {
        const base64 = event.target?.result as string
        if (!base64) return
        setPendingFiles(prev => [
          ...prev,
          {
            tempId: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            fileName: file.name,
            fileData: base64,
            fileSize: file.size,
            contentType: file.type || "application/octet-stream",
          },
        ])
      }
      reader.readAsDataURL(file)
    })

    if (oversized.length > 0) {
      setAttachmentError(
        `Các tệp sau vượt quá giới hạn 4MB nên chưa được thêm: ${oversized.join(", ")}`
      )
    }
  }

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      readFilesToPending(e.target.files)
    }
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  const handleDropFiles = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setIsDraggingFile(false)
    if (e.dataTransfer?.files?.length) {
      readFilesToPending(e.dataTransfer.files)
    }
  }

  const handleRemovePendingFile = (tempId: string) => {
    setPendingFiles(prev => prev.filter(f => f.tempId !== tempId))
  }

  const handleDeleteExistingAttachment = async (attachmentId: string) => {
    const res = await deleteTaskAttachment(attachmentId)
    if (res.success) {
      setExistingAttachments(prev => prev.filter(a => a.id !== attachmentId))
    } else {
      setAttachmentError(res.error || "Không thể xóa tệp đính kèm.")
    }
  }

  const toggleMultiAssignee = (uid: string) => {
    setMultiAssigneeIds(prev =>
      prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid]
    )
  }

  const toggleCollaborator = (uid: string) => {
    setCollaboratorUserIds(prev =>
      prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid]
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)

    if (!title.trim()) {
      setErrorMsg("Vui lòng nhập tên công việc.")
      return
    }

    if (assignmentMode === "MULTI_INDIVIDUAL") {
      if (multiAssigneeIds.length === 0) {
        setErrorMsg("Vui lòng chọn ít nhất 1 cá nhân trong danh sách giao việc đồng loạt.")
        return
      }
    } else if (assignmentMode === "GROUP") {
      const grp = taskGroups.find(g => g.id === taskGroupId)
      if (!assignedToUserId && !grp?.leaderUserId) {
        setErrorMsg(
          "Mỗi nhiệm vụ phải có một người chịu trách nhiệm chính (Người điều phối nhóm)."
        )
        return
      }
    } else {
      if (!assignedToUserId) {
        setErrorMsg("Mỗi nhiệm vụ luôn phải có một người chịu trách nhiệm chính.")
        return
      }
    }

    setSubmitting(true)
    try {
      let emailsSent = 0
      let createdCount = 1

      const resolvedCategory =
        category.trim() ||
        (selectedTemplateObj ? `RACI ${selectedTemplateObj.itemCode}` : editingTask?.category || "Khảo thí")

      const normalizedChecklistSteps: ChecklistStepItem[] = checklistSteps.map((s, idx) => ({
        ...s,
        order: idx + 1,
        assigneeUserId: s.assigneeUserId || null,
        assigneeName: s.assigneeUserId
          ? s.assigneeName || resolveStaffName(s.assigneeUserId)
          : null,
        dueDate: s.dueDate || null,
        dependsOnStepId: s.dependsOnStepId || null,
      }))

      if (editingTask?.id) {
        const res: any = await updateQaWorkspaceTask(editingTask.id, {
          title,
          description,
          category: resolvedCategory,
          taskGroupId: taskGroupId || null,
          workspaceCardKey,
          assignedToUserId: assignedToUserId || undefined,
          collaboratorUserIds,
          reviewerUserId: reviewerUserId || null,
          startDate,
          endDate,
          reviewDueDate: reviewDueDate || null,
          priority,
          deliverables,
          completionCriteria,
          requiredEvidences,
          checklist: normalizedChecklistSteps,
          checklistSteps: normalizedChecklistSteps,
          requiresApproval,
          positionCodes: selectedTemplateObj
            ? selectedTemplateObj.rPositions
            : selectedPositionCode
            ? [selectedPositionCode]
            : undefined,
          templateSnapshot: selectedTemplateObj
            ? {
                templateId: selectedTemplateObj.id,
                itemCode: selectedTemplateObj.itemCode,
                version: selectedTemplateObj.version,
                title: selectedTemplateObj.title,
                detailTask: selectedTemplateObj.detailTask,
                mainTask: selectedTemplateObj.mainTask,
                functionGroup: selectedTemplateObj.functionGroup,
                frequency: selectedTemplateObj.frequency,
                reportCadences: selectedTemplateObj.reportCadences,
                deliverables: selectedTemplateObj.deliverables,
                kpiTarget: selectedTemplateObj.kpiTarget,
                completionCriteria: selectedTemplateObj.completionCriteria,
                accountablePositionCode: selectedTemplateObj.accountablePositionCode,
                rPositions: selectedTemplateObj.rPositions,
                cPositions: selectedTemplateObj.cPositions,
                iPositions: selectedTemplateObj.iPositions,
                selectedPositionCode: selectedPositionCode || selectedTemplateObj.rPositions[0] || null,
                capturedAt: new Date().toISOString(),
              }
            : null,
          sendEmailNotification,
          scopeCampusId: scopeCampusId || null,
          scopeGradeLevel: scopeGradeLevel || null,
          scopeClassId: scopeClassId || null,
          scopeSubject: scopeSubject || null,
          scopeSurveyPeriod: scopeSurveyPeriod || null,
          expectedVersion: editingTask.qaMeta?.version,
        })
        if (!res.success) {
          setErrorMsg(res.error || "Không thể cập nhật nhiệm vụ.")
          return
        }
        emailsSent = res.emailsSentCount || 0

        if (pendingFiles.length > 0) {
          for (const pf of pendingFiles) {
            await addTaskAttachment(editingTask.id, {
              fileName: pf.fileName,
              fileData: pf.fileData,
              fileSize: pf.fileSize,
              contentType: pf.contentType,
            })
          }
        }
      } else {
        const res: any = await createQaWorkspaceTask({
          title,
          description,
          category: resolvedCategory,
          taskGroupId: taskGroupId || null,
          workspaceCardKey,
          assignmentMode,
          assignedToUserId: assignedToUserId || null,
          assignedToUserIds:
            assignmentMode === "MULTI_INDIVIDUAL" ? multiAssigneeIds : undefined,
          collaboratorUserIds,
          reviewerUserId: reviewerUserId || null,
          startDate,
          endDate,
          reviewDueDate: reviewDueDate || null,
          priority,
          deliverables,
          completionCriteria,
          requiredEvidences,
          checklist: normalizedChecklistSteps,
          checklistSteps: normalizedChecklistSteps,
          requiresApproval,
          positionCodes: selectedTemplateObj
            ? selectedTemplateObj.rPositions
            : selectedPositionCode
            ? [selectedPositionCode]
            : undefined,
          templateSnapshot: selectedTemplateObj
            ? {
                templateId: selectedTemplateObj.id,
                itemCode: selectedTemplateObj.itemCode,
                version: selectedTemplateObj.version,
                title: selectedTemplateObj.title,
                detailTask: selectedTemplateObj.detailTask,
                mainTask: selectedTemplateObj.mainTask,
                functionGroup: selectedTemplateObj.functionGroup,
                frequency: selectedTemplateObj.frequency,
                reportCadences: selectedTemplateObj.reportCadences,
                deliverables: selectedTemplateObj.deliverables,
                kpiTarget: selectedTemplateObj.kpiTarget,
                completionCriteria: selectedTemplateObj.completionCriteria,
                accountablePositionCode: selectedTemplateObj.accountablePositionCode,
                rPositions: selectedTemplateObj.rPositions,
                cPositions: selectedTemplateObj.cPositions,
                iPositions: selectedTemplateObj.iPositions,
                selectedPositionCode: selectedPositionCode || selectedTemplateObj.rPositions[0] || null,
                capturedAt: new Date().toISOString(),
              }
            : null,
          workflowStatus: saveAsDraft ? "DRAFT" : "ASSIGNED",
          isDraft: saveAsDraft,
          sendEmailNotification: !saveAsDraft && sendEmailNotification,
          recurrenceRule:
            assignmentMode === "RECURRING"
              ? {
                  frequency: recurrenceFreq,
                  interval: 1,
                  dayOfWeek: recurrenceFreq === "WEEKLY" ? recurrenceDayOfWeek : undefined,
                  dayOfMonth:
                    recurrenceFreq === "MONTHLY" ? recurrenceDayOfMonth : undefined,
                  isActive: true,
                  autoPublish: true,
                  approvedForAutoRelease: true,
                }
              : null,
          academicYearId: academicYearId || null,
          scopeCampusId: scopeCampusId || null,
          scopeGradeLevel: scopeGradeLevel || null,
          scopeClassId: scopeClassId || null,
          scopeSubject: scopeSubject || null,
          scopeSurveyPeriod: scopeSurveyPeriod || null,
          sourceModule: (sourceModule as any) || null,
          sourceRecordId: sourceRecordId || null,
          sourceUrl: sourceUrl || null,
        })
        if (!res.success) {
          setErrorMsg(res.error || "Lỗi phát hành phiếu giao việc.")
          return
        }
        emailsSent = res.emailsSentCount || 0
        createdCount = res.createdCount || 1

        if (pendingFiles.length > 0) {
          const targetTaskIds: string[] = Array.isArray(res.createdTaskIds)
            ? res.createdTaskIds
            : res.primaryTaskId
            ? [res.primaryTaskId]
            : []
          for (const tid of targetTaskIds) {
            for (const pf of pendingFiles) {
              await addTaskAttachment(tid, {
                fileName: pf.fileName,
                fileData: pf.fileData,
                fileSize: pf.fileSize,
                contentType: pf.contentType,
              })
            }
          }
        }
      }

      onSuccess({
        emailsSentCount: emailsSent,
        createdCount,
        isDraft: saveAsDraft,
      })
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white w-full max-w-4xl rounded-2xl shadow-2xl border border-[#E2E8F0] overflow-hidden my-6 flex flex-col max-h-[92vh]">
        {/* Header — Sky-Line Deep Pine (#003B3A) */}
        <div className="px-6 py-4 bg-[#003B3A] border-b border-[#00A19A]/40 text-white flex items-center justify-between">
          <div>
            <span className="text-[11px] font-semibold text-[#5EEAD4]">
              Phiếu giao việc chuẩn hóa — QA Workspace | KT&ĐBCL
            </span>
            <h2 className="text-lg font-extrabold text-white mt-0.5">
              {editingTask ? "Cập nhật phiếu giao việc" : "Phát hành phiếu giao việc mới"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 0. Chọn mẫu nhiệm vụ theo vị trí (Ma trận RACI Ban KT&ĐBCL) */}
          {!editingTask && positionCatalog && positionCatalog.templates.length > 0 && (
            <div className="rounded-2xl border border-teal-200 bg-[#F0FDFA]/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="block text-xs font-bold text-[#003B3A]">
                    Chọn mẫu nhiệm vụ theo vị trí (Ma trận RACI Ban KT&amp;ĐBCL)
                  </label>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Chọn vị trí để gợi ý mẫu vai trò R — hệ thống tự điền tiêu đề, mô tả, đầu ra, KPI và lưu phiên bản mẫu tại thời điểm giao.
                  </p>
                </div>
                {selectedTemplateObj && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTemplateId("")
                      setSelectedPositionCode("")
                    }}
                    className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                  >
                    Bỏ chọn mẫu
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Vị trí phụ trách (07 vị trí Ban KT&amp;ĐBCL)
                  </label>
                  <select
                    value={selectedPositionCode}
                    onChange={(e) => {
                      setSelectedPositionCode(e.target.value)
                      setSelectedTemplateId("")
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#003B3A]"
                  >
                    <option value="">-- Tất cả 07 vị trí ({positionCatalog.templates.filter(t => t.isActive).length} mẫu) --</option>
                    {positionCatalog.positions.map((pos) => (
                      <option key={pos.positionCode} value={pos.positionCode}>
                        {pos.positionCode} — {pos.positionName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Chọn mẫu nhiệm vụ ({activeRaciTemplates.length} mẫu R phù hợp)
                  </label>
                  <select
                    value={selectedTemplateId}
                    onChange={(e) => {
                      const found = positionCatalog.templates.find((t) => t.id === e.target.value)
                      if (found) applyTemplateToForm(found, selectedPositionCode || found.rPositions[0])
                      else setSelectedTemplateId("")
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-teal-300 bg-white text-xs font-semibold text-[#003B3A]"
                  >
                    <option value="">-- Chọn mẫu nhiệm vụ để điền sẵn --</option>
                    {activeRaciTemplates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.title} ({tpl.rPositions.join(" + ")})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {selectedTemplateObj && (
                <div className="rounded-xl bg-white border border-teal-200 p-3 space-y-1.5 text-[11px]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded bg-[#003B3A] text-white font-bold">
                      Mã {selectedTemplateObj.itemCode} · v{selectedTemplateObj.version}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-teal-50 text-[#00736E] border border-teal-200 font-semibold">
                      R: {selectedTemplateObj.rPositions.join(", ")}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-[#059669] border border-emerald-200 font-semibold">
                      A: {selectedTemplateObj.accountablePositionCode} ({POSITION_NAME_BY_CODE[selectedTemplateObj.accountablePositionCode]})
                    </span>
                    {selectedTemplateObj.cPositions.length > 0 && (
                      <span className="px-2 py-0.5 rounded bg-amber-50 text-[#D97706] border border-amber-200 font-medium">
                        C (Tham vấn): {selectedTemplateObj.cPositions.join(", ")}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                      Tần suất: {selectedTemplateObj.frequency}
                    </span>
                  </div>

                  {selectedTemplateObj.rPositions.length > 1 && (
                    <div className="text-[#00736E] font-medium">
                      • Nhiệm vụ phối hợp đa vị trí ({selectedTemplateObj.rPositions.join(" & ")}): Mặc định tạo <strong>01 công việc chung</strong> cho cùng đợt/phạm vi — chọn 01 đầu mối tổng hợp chính và thêm người cùng thực hiện ở mục Người phối hợp.
                    </div>
                  )}

                  {selectedTemplateObj.adminNote && (
                    <div className="text-[#D97706] font-semibold">
                      • Lưu ý: {selectedTemplateObj.adminNote}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 4 Phương thức giao việc (Mục IV) */}
          {!editingTask && (
            <div>
              <label className="block text-xs font-bold text-[#003B3A] mb-2">
                1. Phương thức giao việc (Mỗi nhiệm vụ luôn có một người chịu trách nhiệm chính)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {[
                  {
                    mode: "GROUP" as AssignmentMode,
                    title: "Giao cho nhóm",
                    desc: "Điều phối viên chịu trách nhiệm & báo mail cả nhóm",
                    icon: Users,
                  },
                  {
                    mode: "INDIVIDUAL" as AssignmentMode,
                    title: "Giao cá nhân",
                    desc: "1 người phụ trách chính + người phối hợp",
                    icon: UserCheck,
                  },
                  {
                    mode: "MULTI_INDIVIDUAL" as AssignmentMode,
                    title: "Nhiều cá nhân",
                    desc: "Tạo nhiệm vụ độc lập cho từng người cùng đợt",
                    icon: UsersRound,
                  },
                  {
                    mode: "RECURRING" as AssignmentMode,
                    title: "Việc định kỳ",
                    desc: "Theo tuần/tháng, chống sinh trùng tự động",
                    icon: Repeat,
                  },
                ].map(item => {
                  const Icon = item.icon
                  const active = assignmentMode === item.mode
                  return (
                    <button
                      key={item.mode}
                      type="button"
                      onClick={() => setAssignmentMode(item.mode)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        active
                          ? "border-[#00A19A] bg-[#F0FDFA] ring-2 ring-[#00A19A]/20"
                          : "border-slate-200 hover:border-slate-300 bg-white"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <Icon
                          className={`w-4 h-4 ${
                            active ? "text-[#00736E]" : "text-slate-500"
                          }`}
                        />
                        <span className="text-xs font-extrabold text-slate-900">
                          {item.title}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                        {item.desc}
                      </p>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Tên việc, nội dung & nhóm nghiệp vụ */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-8">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tên công việc / Nhiệm vụ <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="VD: Rà soát ma trận đề kiểm tra giữa kỳ khối 6 và nộp bảng tổng hợp điều chỉnh"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:border-teal-200 focus:outline-none"
              />
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Mức độ ưu tiên
              </label>
              <select
                value={priority}
                onChange={e => setPriority(e.target.value as any)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white focus:border-teal-200 focus:outline-none"
              >
                <option value="LOW">Thấp</option>
                <option value="MEDIUM">Bình thường</option>
                <option value="HIGH">Ưu tiên cao</option>
                <option value="URGENT">Khẩn cấp / Quan trọng</option>
              </select>
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Thẻ không gian chức năng
              </label>
              <select
                value={workspaceCardKey}
                onChange={e => setWorkspaceCardKey(e.target.value as WorkspaceCardKey)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {DEFAULT_WORKSPACE_CARDS.map(c => (
                  <option key={c.key} value={c.key}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nhóm nhân sự chuyên môn
              </label>
              <select
                value={taskGroupId}
                onChange={e => setTaskGroupId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="">-- Toàn Ban KT&ĐBCL --</option>
                {taskGroups.map(g => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Danh mục nghiệp vụ (theo Nhiệm vụ vị trí)
              </label>
              <select
                value={
                  selectedTemplateObj
                    ? `RACI ${selectedTemplateObj.itemCode}`
                    : category
                }
                onChange={(e) => {
                  const val = e.target.value
                  setCategory(val)
                  const codeMatch = val.match(/^RACI\s+(\d+(?:\.\d+)+)$/i)
                  if (codeMatch && positionCatalog?.templates) {
                    const matchedTpl = positionCatalog.templates.find(
                      (t) => t.itemCode === codeMatch[1]
                    )
                    if (matchedTpl) {
                      setSelectedTemplateId(matchedTpl.id)
                      if (!selectedPositionCode && matchedTpl.rPositions[0]) {
                        setSelectedPositionCode(matchedTpl.rPositions[0])
                      }
                      if (!deliverables.trim() && matchedTpl.deliverables) {
                        setDeliverables(matchedTpl.deliverables)
                      }
                    }
                  } else {
                    setSelectedTemplateId("")
                  }
                }}
                className="w-full px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white text-xs font-semibold text-[#003B3A] focus:border-[#00A19A] focus:outline-none"
              >
                <option value="">
                  -- Chọn nhiệm vụ theo vị trí ({positionBoundCategoryTemplates.length} mục) --
                </option>
                {category &&
                  !positionBoundCategoryTemplates.some(
                    (t) => `RACI ${t.itemCode}` === category
                  ) && (
                    <option value={category}>{category} (hiện tại)</option>
                  )}
                {positionBoundCategoryTemplates.map((tpl) => {
                  const cleanTitle = tpl.title
                    .replace(
                      new RegExp(`^\\[?${tpl.itemCode.replace(/\./g, "\\.")}\\]?\\.?\\s*`, "i"),
                      ""
                    )
                    .trim()
                  return (
                    <option key={tpl.id} value={`RACI ${tpl.itemCode}`}>
                      [{tpl.itemCode}] {cleanTitle}
                    </option>
                  )
                })}
              </select>
            </div>

            <div className="md:col-span-12">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nội dung hướng dẫn & bối cảnh thực hiện
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={e => setDescription(e.target.value)}
                placeholder="Mô tả rõ yêu cầu chuyên môn, phạm vi áp dụng, quy định tham chiếu..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:border-teal-200 focus:outline-none"
              />
            </div>
          </div>

          {/* Người chịu trách nhiệm chính, Người phối hợp & Người duyệt (Lọc theo Tổ chuyên môn mặc định) */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <div className="text-xs font-extrabold text-slate-800">
                Phân công nhân sự thực hiện & nghiệm thu
              </div>
              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-slate-600">
                  Tổ chuyên môn:
                </label>
                <select
                  value={selectedDeptFilter}
                  onChange={e => setSelectedDeptFilter(e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-teal-200 bg-teal-50 text-teal-800 text-xs font-extrabold"
                >
                  {(departments.length > 0
                    ? departments
                    : [{ code: "KT&ĐBCL", name: "KT&ĐBCL" }]
                  ).map((d: any) => (
                    <option key={d.code} value={d.code}>
                      {d.name} {d.code === defaultDepartment ? "(Mặc định)" : ""}
                    </option>
                  ))}
                  <option value="ALL">Tất cả Tổ chuyên môn ({allStaffUsers.length} nhân sự)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {assignmentMode === "MULTI_INDIVIDUAL" ? (
                      <div className="md:col-span-2">
                        <label className="block text-xs font-bold text-slate-800 mb-1.5">
                          Chọn danh sách cá nhân nhận nhiệm vụ độc lập trong cùng đợt ({multiAssigneeIds.length} người đã chọn) <span className="text-rose-600">*</span>
                        </label>
                        <div className="max-h-36 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5 bg-white p-2.5 rounded-xl border border-slate-200">
                          {staffPool.map(u => {
                            const checked = multiAssigneeIds.includes(u.id)
                            return (
                              <label
                                key={u.id}
                                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${
                                  checked ? "bg-teal-50 text-teal-800 font-bold" : "hover:bg-slate-50"
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleMultiAssignee(u.id)}
                                  className="rounded text-teal-800"
                                />
                                <span className="truncate">{u.fullName}</span>
                              </label>
                            )
                          })}
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs font-bold text-slate-800 mb-1">
                          {assignmentMode === "GROUP"
                            ? "Người điều phối nhóm (Chịu trách nhiệm chính) *"
                            : "Người chịu trách nhiệm chính *"}
                        </label>
                        <select
                          required
                          value={assignedToUserId}
                          onChange={e => setAssignedToUserId(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                        >
                          <option value="">-- Chọn người chịu trách nhiệm chính --</option>
                          {staffPool.map(u => (
                            <option key={u.id} value={u.id}>
                              {u.fullName} ({u.teacher?.departmentRel?.name || u.email})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-bold text-slate-800 mb-1">
                        Người duyệt kết quả (Nghiệm thu)
                      </label>
                      <select
                        value={reviewerUserId}
                        onChange={e => setReviewerUserId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                      >
                        <option value="">-- Mặc định Người giao việc / Trưởng ban duyệt --</option>
                        {staffPool.map(u => (
                          <option key={u.id} value={u.id}>
                            {u.fullName} ({u.teacher?.departmentRel?.name || u.role})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Người phối hợp */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Người phối hợp thực hiện ({collaboratorUserIds.length} người)
                    </label>
                    <div className="max-h-28 overflow-y-auto flex flex-wrap gap-1.5 bg-white p-2.5 rounded-xl border border-slate-200">
                      {staffPool.map(u => {
                        const selected = collaboratorUserIds.includes(u.id)
                        return (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => toggleCollaborator(u.id)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                              selected
                                ? "bg-teal-500 text-white"
                                : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                            }`}
                          >
                            {u.fullName}
                          </button>
                        )
                      })}
                    </div>
                  </div>

            {/* Cấu hình lịch định kỳ nếu chọn RECURRING */}
            {assignmentMode === "RECURRING" && (
              <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Chu kỳ lặp lại
                  </label>
                  <select
                    value={recurrenceFreq}
                    onChange={e => setRecurrenceFreq(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    <option value="WEEKLY">Hàng tuần</option>
                    <option value="MONTHLY">Hàng tháng</option>
                  </select>
                </div>
                {recurrenceFreq === "WEEKLY" ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Thứ phát hành trong tuần
                    </label>
                    <select
                      value={recurrenceDayOfWeek}
                      onChange={e => setRecurrenceDayOfWeek(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    >
                      <option value={1}>Thứ Hai</option>
                      <option value={2}>Thứ Ba</option>
                      <option value={3}>Thứ Tư</option>
                      <option value={4}>Thứ Năm</option>
                      <option value={5}>Thứ Sáu</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Ngày phát hành trong tháng
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={28}
                      value={recurrenceDayOfMonth}
                      onChange={e => setRecurrenceDayOfMonth(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    />
                  </div>
                )}
                <div className="flex items-end">
                  <span className="text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-xl font-semibold">
                    Tự động gắn khoá chống sinh trùng (recurrenceInstanceKey) theo kỳ.
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Thời hạn thực hiện & Thời hạn duyệt */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Ngày bắt đầu <span className="text-rose-600">*</span>
              </label>
              <DateInput
                required
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Hạn thực hiện (Bàn giao) <span className="text-rose-600">*</span>
              </label>
              <DateInput
                required
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Hạn duyệt kết quả (Tách chậm duyệt)
              </label>
              <DateInput
                value={reviewDueDate}
                onChange={e => setReviewDueDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          {/* Sản phẩm đầu ra, Tiêu chí hoàn thành & Minh chứng cần nộp */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Sản phẩm đầu ra yêu cầu
              </label>
              <textarea
                rows={2}
                value={deliverables}
                onChange={e => setDeliverables(e.target.value)}
                placeholder="VD: Bảng tổng hợp điều chỉnh ma trận đề khối 6"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tiêu chí hoàn thành (Nghiệm thu)
              </label>
              <textarea
                rows={2}
                value={completionCriteria}
                onChange={e => setCompletionCriteria(e.target.value)}
                placeholder="VD: Đủ 100% môn học, đúng cấu trúc chuẩn đầu ra"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Minh chứng cần nộp
              </label>
              <textarea
                rows={2}
                value={requiredEvidences}
                onChange={e => setRequiredEvidences(e.target.value)}
                placeholder="VD: File PDF/Excel biên bản rà soát hoặc link Google Drive"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
              />
            </div>
          </div>

          {/* Công việc con, Checklist & Lộ trình thực hiện theo từng bước */}
          <div className="bg-[#F8FAFC] p-4 rounded-xl border border-[#E2E8F0] space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-extrabold text-[#003B3A] flex items-center gap-1.5">
                <CheckSquare className="w-4 h-4 text-[#008B85]" />
                <span>
                  Lộ trình thực hiện / Checklist công việc con & Phụ thuộc bước ({checklistSteps.length})
                </span>
              </label>
              <span className="text-[11px] text-slate-500">
                Tiến độ checklist được tách độc lập với đánh giá chất lượng của người duyệt
              </span>
            </div>

            {/* Ô nhập bước mới kèm người phụ trách, hạn bước & phụ thuộc */}
            <div className="bg-white p-3 rounded-xl border border-[#E2E8F0] space-y-2.5">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newStepTitle}
                  onChange={e => setNewStepTitle(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      handleAddChecklistStep()
                    }
                  }}
                  placeholder="Nhập tên bước thực hiện / công việc con (nhấn Enter để thêm nhanh)..."
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white focus:border-[#00A19A] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddChecklistStep}
                  disabled={!newStepTitle.trim()}
                  className="px-4 py-2 rounded-xl bg-[#008B85] hover:bg-[#00736E] disabled:opacity-45 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm bước
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Người phụ trách bước
                  </label>
                  <select
                    value={newStepAssigneeId}
                    onChange={e => setNewStepAssigneeId(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white text-slate-700 focus:border-[#00A19A] focus:outline-none"
                  >
                    <option value="">-- Theo người phụ trách chính --</option>
                    {staffPool.map(u => (
                      <option key={u.id} value={u.id}>
                        {u.fullName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Hạn hoàn thành bước
                  </label>
                  <DateInput
                    value={newStepDueDate}
                    min={startDate || undefined}
                    max={endDate || undefined}
                    onChange={e => setNewStepDueDate(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white text-slate-700 tabular-nums focus:border-[#00A19A] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Phụ thuộc bước trước
                  </label>
                  <select
                    value={newStepDependsOn}
                    onChange={e => setNewStepDependsOn(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white text-slate-700 focus:border-[#00A19A] focus:outline-none"
                  >
                    <option value="">-- Không phụ thuộc bước trước --</option>
                    {checklistSteps.map((s, idx) => (
                      <option key={s.id} value={s.id}>
                        Bước {idx + 1}: {s.title.slice(0, 32)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Danh sách bước dạng Lộ trình (Timeline) trực quan */}
            {checklistSteps.length > 0 && (
              <div className="relative pl-4 space-y-2 tabular-nums">
                <div
                  aria-hidden="true"
                  className="absolute left-[15px] top-4 bottom-4 w-0.5 bg-[#CCFBF1]"
                />
                {checklistSteps.map((step, index) => {
                  const depIdx = checklistSteps.findIndex(
                    s => s.id === step.dependsOnStepId
                  )
                  const isEditingThis = editingStepId === step.id
                  const stepAssigneeLabel =
                    step.assigneeName || resolveStaffName(step.assigneeUserId)
                  const isAfterTaskEnd = Boolean(
                    step.dueDate && endDate && String(step.dueDate).slice(0, 10) > endDate
                  )

                  return (
                    <div key={step.id} className="relative flex items-start gap-3">
                      <span
                        className={`relative z-10 mt-2.5 w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ring-4 ring-[#F8FAFC] ${
                          step.completed
                            ? "bg-[#059669] text-white"
                            : "bg-[#003B3A] text-white"
                        }`}
                      >
                        {index + 1}
                      </span>

                      <div className="flex-1 bg-white px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] hover:border-teal-300 transition-colors">
                        {isEditingThis ? (
                          <div className="space-y-2.5">
                            <input
                              type="text"
                              value={editStepTitle}
                              onChange={e => setEditStepTitle(e.target.value)}
                              onKeyDown={e => {
                                if (e.key === "Enter") {
                                  e.preventDefault()
                                  handleSaveEditStep()
                                } else if (e.key === "Escape") {
                                  cancelEditStep()
                                }
                              }}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-[#00A19A] text-xs font-semibold text-[#003B3A] focus:outline-none"
                              autoFocus
                            />
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <select
                                value={editStepAssigneeId}
                                onChange={e => setEditStepAssigneeId(e.target.value)}
                                className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                              >
                                <option value="">-- Theo người phụ trách chính --</option>
                                {staffPool.map(u => (
                                  <option key={u.id} value={u.id}>
                                    {u.fullName}
                                  </option>
                                ))}
                              </select>
                              <DateInput
                                value={editStepDueDate}
                                min={startDate || undefined}
                                max={endDate || undefined}
                                onChange={e => setEditStepDueDate(e.target.value)}
                                className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white tabular-nums"
                              />
                              <select
                                value={editStepDependsOn}
                                onChange={e => setEditStepDependsOn(e.target.value)}
                                className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                              >
                                <option value="">-- Không phụ thuộc --</option>
                                {checklistSteps
                                  .filter(s => s.id !== step.id)
                                  .map(s => {
                                    const otherIdx = checklistSteps.findIndex(x => x.id === s.id)
                                    return (
                                      <option key={s.id} value={s.id}>
                                        Bước {otherIdx + 1}: {s.title.slice(0, 28)}
                                      </option>
                                    )
                                  })}
                              </select>
                            </div>
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={cancelEditStep}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                              >
                                Hủy
                              </button>
                              <button
                                type="button"
                                onClick={handleSaveEditStep}
                                disabled={!editStepTitle.trim()}
                                className="px-2.5 py-1 rounded-lg bg-[#003B3A] text-white text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#004D47] disabled:opacity-45 cursor-pointer"
                              >
                                <Check className="w-3 h-3" /> Lưu bước
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 space-y-1.5">
                              <div className="text-xs font-bold text-[#003B3A] leading-snug">
                                {step.title}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border ${
                                    stepAssigneeLabel
                                      ? "bg-[#F0FDFA] text-[#00736E] border-[#CCFBF1] font-semibold"
                                      : "bg-slate-50 text-slate-500 border-slate-200"
                                  }`}
                                >
                                  <User className="w-3 h-3 shrink-0" />
                                  {stepAssigneeLabel || "Theo người phụ trách chính"}
                                </span>

                                {step.dueDate && (
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border font-semibold ${
                                      isAfterTaskEnd
                                        ? "bg-amber-50 text-[#D97706] border-amber-200"
                                        : "bg-slate-50 text-slate-700 border-slate-200"
                                    }`}
                                    title={
                                      isAfterTaskEnd
                                        ? "Hạn bước đang vượt quá hạn bàn giao chung của nhiệm vụ"
                                        : undefined
                                    }
                                  >
                                    <Calendar className="w-3 h-3 shrink-0" />
                                    Hạn: {formatStepDateVi(step.dueDate)}
                                    {isAfterTaskEnd && " (vượt hạn chung)"}
                                  </span>
                                )}

                                {depIdx >= 0 && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                                    <Link2 className="w-3 h-3 shrink-0" />
                                    Cần xong Bước {depIdx + 1} trước
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleMoveChecklistStep(index, -1)}
                                disabled={index === 0}
                                title="Di chuyển lên"
                                className="p-1 rounded-lg text-slate-400 hover:text-[#003B3A] hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveChecklistStep(index, 1)}
                                disabled={index === checklistSteps.length - 1}
                                title="Di chuyển xuống"
                                className="p-1 rounded-lg text-slate-400 hover:text-[#003B3A] hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => startEditingStep(step)}
                                title="Chỉnh sửa bước"
                                className="p-1 rounded-lg text-slate-400 hover:text-[#008B85] hover:bg-teal-50 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveChecklistStep(step.id)}
                                title="Xóa bước"
                                className="p-1 rounded-lg text-slate-400 hover:text-[#E11D48] hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Tài liệu / File đính kèm */}
          <div className="bg-[#F8FAFC] p-4 rounded-xl border border-[#E2E8F0] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-extrabold text-[#003B3A] flex items-center gap-1.5">
                <Paperclip className="w-4 h-4 text-[#008B85]" />
                <span>
                  Tài liệu / File đính kèm ({existingAttachments.length + pendingFiles.length})
                </span>
              </label>
              <span className="text-[11px] text-slate-500">
                Hỗ trợ PDF, Word, Excel, PowerPoint, hình ảnh (tối đa 4MB / tệp)
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              onChange={handleFileInputChange}
              className="hidden"
            />

            <div
              onDragOver={e => {
                e.preventDefault()
                setIsDraggingFile(true)
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={handleDropFiles}
              onClick={() => fileInputRef.current?.click()}
              className={`rounded-xl border-2 border-dashed px-4 py-3.5 text-center transition-colors cursor-pointer ${
                isDraggingFile
                  ? "border-[#00A19A] bg-[#F0FDFA]"
                  : "border-teal-200 bg-white hover:border-[#00A19A] hover:bg-[#F0FDFA]/50"
              }`}
            >
              <div className="flex items-center justify-center gap-2 text-xs font-bold text-[#00736E]">
                <Upload className="w-4 h-4 shrink-0" />
                <span>Chọn tệp từ máy tính hoặc kéo thả tài liệu vào đây</span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1">
                Có thể chọn nhiều tệp cùng lúc; tệp sẽ được đính kèm ngay khi phát hành phiếu giao việc.
              </p>
            </div>

            {attachmentError && (
              <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-[#E11D48] text-[11px] font-semibold flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{attachmentError}</span>
              </div>
            )}

            {loadingAttachments && (
              <div className="text-[11px] text-slate-500 italic">
                Đang tải danh sách tệp đính kèm hiện có...
              </div>
            )}

            {(existingAttachments.length > 0 || pendingFiles.length > 0) && (
              <div className="space-y-1.5 tabular-nums">
                {existingAttachments.map(att => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-[#E2E8F0] text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-[#003B3A] shrink-0" />
                      <span className="font-semibold text-[#003B3A] truncate">
                        {att.fileName}
                      </span>
                      <span className="text-[11px] text-slate-500 shrink-0">
                        ({formatFileSize(att.fileSize)})
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-[#059669] border border-emerald-200 text-[10px] font-semibold shrink-0">
                        Đã lưu
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {att.fileData && (
                        <a
                          href={att.fileData}
                          download={att.fileName}
                          onClick={e => e.stopPropagation()}
                          title="Tải xuống"
                          className="p-1 rounded-lg text-slate-400 hover:text-[#008B85] hover:bg-teal-50"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteExistingAttachment(att.id)}
                        title="Xóa tệp đính kèm"
                        className="p-1 rounded-lg text-slate-400 hover:text-[#E11D48] hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}

                {pendingFiles.map(pf => (
                  <div
                    key={pf.tempId}
                    className="flex items-center justify-between gap-2 bg-[#F0FDFA]/60 px-3 py-2 rounded-lg border border-[#CCFBF1] text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Paperclip className="w-3.5 h-3.5 text-[#008B85] shrink-0" />
                      <span className="font-semibold text-[#003B3A] truncate">
                        {pf.fileName}
                      </span>
                      <span className="text-[11px] text-slate-500 shrink-0">
                        ({formatFileSize(pf.fileSize)})
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-teal-100/70 text-[#00736E] text-[10px] font-semibold shrink-0">
                        Chờ tải lên
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemovePendingFile(pf.tempId)}
                      title="Gỡ tệp"
                      className="p-1 rounded-lg text-slate-400 hover:text-[#E11D48] hover:bg-rose-50 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Phạm vi áp dụng: Cơ sở / Năm học / Khối / Lớp / Môn / Đợt & Liên kết nguồn */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Năm học
              </label>
              <select
                value={academicYearId}
                onChange={e => setAcademicYearId(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              >
                <option value="">Tất cả</option>
                {years.map(y => (
                  <option key={y.id} value={y.id}>
                    {y.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Cơ sở
              </label>
              <select
                value={scopeCampusId}
                onChange={e => setScopeCampusId(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
              >
                <option value="">Toàn hệ thống</option>
                {campuses.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Khối lớp
              </label>
              <input
                type="text"
                value={scopeGradeLevel}
                onChange={e => setScopeGradeLevel(e.target.value)}
                placeholder="VD: Khối 6"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Lớp
              </label>
              <input
                type="text"
                value={scopeClassId}
                onChange={e => setScopeClassId(e.target.value)}
                placeholder="VD: 6A1"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Môn học
              </label>
              <input
                type="text"
                value={scopeSubject}
                onChange={e => setScopeSubject(e.target.value)}
                placeholder="VD: Toán, Tiếng Anh"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Đợt / Kỳ khảo sát
              </label>
              <input
                type="text"
                value={scopeSurveyPeriod}
                onChange={e => setScopeSurveyPeriod(e.target.value)}
                placeholder="VD: Giữa HK1"
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
          </div>

          {/* Quy tắc duyệt, Báo email & Lưu nháp */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-slate-200">
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requiresApproval}
                    onChange={e => setRequiresApproval(e.target.checked)}
                    className="rounded text-[#003B3A]"
                  />
                  <span>Yêu cầu người duyệt nghiệm thu trước khi hoàn thành</span>
                </label>

                {!editingTask && (
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveAsDraft}
                      onChange={e => setSaveAsDraft(e.target.checked)}
                      className="rounded text-[#003B3A]"
                    />
                    <span>Lưu nháp (Chưa phát hành thông báo)</span>
                  </label>
                )}
              </div>

              {!saveAsDraft && (
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#00736E] bg-[#F0FDFA] border border-[#CCFBF1] px-3 py-1.5 rounded-lg w-fit cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sendEmailNotification}
                    onChange={e => setSendEmailNotification(e.target.checked)}
                    className="rounded text-[#00A19A]"
                  />
                  <span>
                    {editingTask
                      ? "Gửi lại email thông báo & yêu cầu xác nhận đến các thành viên liên quan"
                      : "Tự động báo email yêu cầu xác nhận & thực hiện đến các thành viên liên quan"}
                  </span>
                </label>
              )}
            </div>

            <div className="flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 rounded-xl bg-[#003B3A] hover:bg-[#004D47] disabled:opacity-50 text-white text-xs font-extrabold shadow-xs cursor-pointer"
              >
                {submitting
                  ? "Đang xử lý..."
                  : editingTask
                  ? "Lưu cập nhật phiếu"
                  : saveAsDraft
                  ? "Lưu bản nháp"
                  : "Xác nhận giao việc & Báo mail"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
