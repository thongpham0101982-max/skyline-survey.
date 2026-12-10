"use client"

import { useEffect, useState } from "react"

export interface FilterCatalogYear {
  id: string
  name: string
  status?: string
}

export interface FilterCatalogCampus {
  id: string
  campusCode?: string
  campusName: string
}

export interface FilterCatalogDepartment {
  id: string
  code?: string
  name: string
}

interface UseFilterCatalogsOptions {
  loadYears?: boolean
  loadCampuses?: boolean
  loadDepartments?: boolean
}

export function useFilterCatalogs(options: UseFilterCatalogsOptions = {}) {
  const { loadYears = true, loadCampuses = true, loadDepartments = false } = options
  const [academicYears, setAcademicYears] = useState<FilterCatalogYear[]>([])
  const [campuses, setCampuses] = useState<FilterCatalogCampus[]>([])
  const [departments, setDepartments] = useState<FilterCatalogDepartment[]>([])
  const [catalogLoading, setCatalogLoading] = useState(true)

  useEffect(() => {
    let active = true
    const tasks: Promise<void>[] = []

    if (loadYears) {
      tasks.push(
        fetch("/api/academic-years?all=true")
          .then((r) => (r.ok ? r.json() : []))
          .then((data) => {
            if (!active) return
            const list = Array.isArray(data) ? data : data?.data || []
            setAcademicYears(list)
          })
          .catch(() => {})
      )
    }

    if (loadCampuses) {
      tasks.push(
        fetch("/api/campuses")
          .then((r) => (r.ok ? r.json() : []))
          .then((data) => {
            if (!active) return
            const list = Array.isArray(data) ? data : data?.data || []
            setCampuses(list)
          })
          .catch(() => {})
      )
    }

    if (loadDepartments) {
      tasks.push(
        fetch("/api/departments")
          .then((r) => (r.ok ? r.json() : []))
          .then((data) => {
            if (!active) return
            const list = Array.isArray(data) ? data : data?.data || []
            setDepartments(list)
          })
          .catch(() => {})
      )
    }

    Promise.all(tasks).finally(() => {
      if (active) setCatalogLoading(false)
    })

    return () => {
      active = false
    }
  }, [loadYears, loadCampuses, loadDepartments])

  return { academicYears, campuses, departments, catalogLoading }
}
