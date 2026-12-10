"use client"

import * as React from "react"
import { Calendar } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * Pure helpers for converting between ISO date/datetime strings
 * (`YYYY-MM-DD`, `YYYY-MM-DDTHH:mm`) and Vietnamese display strings
 * (`dd/mm/yyyy`, `dd/mm/yyyy HH:mm`).
 */

export function isValidCalendarDate(day: number, month: number, year: number): boolean {
  if (!Number.isInteger(day) || !Number.isInteger(month) || !Number.isInteger(year)) return false
  if (year < 1000 || year > 9999) return false
  if (month < 1 || month > 12) return false
  if (day < 1 || day > 31) return false
  const d = new Date(year, month - 1, day)
  return d.getFullYear() === year && d.getMonth() === month - 1 && d.getDate() === day
}

export function isoToDisplayDate(iso: string | undefined | null): string {
  if (!iso) return ""
  const match = String(iso).trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return ""
  const [, yyyy, mm, dd] = match
  return `${dd}/${mm}/${yyyy}`
}

export function displayToIsoDate(display: string | undefined | null): string | null {
  if (!display) return ""
  const trimmed = display.trim()
  if (!trimmed) return ""

  // Accept pasted ISO format YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/)
  if (isoMatch) {
    const year = Number(isoMatch[1])
    const month = Number(isoMatch[2])
    const day = Number(isoMatch[3])
    if (!isValidCalendarDate(day, month, year)) return null
    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
  }

  // Standard Vietnamese dd/mm/yyyy (also accepts dd-mm-yyyy or dd.mm.yyyy, 1 or 2 digit d/m)
  const vnMatch = trimmed.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/)
  if (!vnMatch) return null
  const day = Number(vnMatch[1])
  const month = Number(vnMatch[2])
  const year = Number(vnMatch[3])
  if (!isValidCalendarDate(day, month, year)) return null
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

export function formatDateTyping(raw: string, prevValue: string): string {
  // Allow clearing
  if (!raw) return ""

  // If user pasted ISO YYYY-MM-DD
  const isoPaste = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (isoPaste) {
    return `${isoPaste[3]}/${isoPaste[2]}/${isoPaste[1]}`
  }

  // If deleting a trailing slash, let it delete naturally
  if (raw.length < prevValue.length && prevValue.endsWith("/") && raw === prevValue.slice(0, -1)) {
    return raw
  }

  // Support typing single-digit day/month followed by '/' (e.g. "9/" -> "09/", "09/5/" -> "09/05/")
  if (raw.length > prevValue.length) {
    const singleDaySlash = raw.match(/^(\d)[/.-]$/)
    if (singleDaySlash) {
      return `0${singleDaySlash[1]}/`
    }
    const singleMonthSlash = raw.match(/^(\d{2})\/(\d)[/.-]$/)
    if (singleMonthSlash) {
      return `${singleMonthSlash[1]}/0${singleMonthSlash[2]}/`
    }
  }

  // Keep only digits and slashes; if user typed digits continuously, auto-insert slashes
  const digits = raw.replace(/\D/g, "").slice(0, 8)
  if (digits.length <= 2) {
    if (digits.length === 2 && raw.length > prevValue.length && !raw.endsWith("/")) {
      return `${digits}/`
    }
    return digits
  }
  if (digits.length <= 4) {
    const dd = digits.slice(0, 2)
    const mm = digits.slice(2)
    if (digits.length === 4 && raw.length > prevValue.length && !raw.endsWith("/")) {
      return `${dd}/${mm}/`
    }
    return `${dd}/${mm}`
  }
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)}`
}

export function isoToDisplayDateTime(iso: string | undefined | null): string {
  if (!iso) return ""
  const match = String(iso).trim().match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/)
  if (!match) {
    // Fallback if only date part was passed
    const dateOnly = isoToDisplayDate(iso)
    return dateOnly ? `${dateOnly} 00:00` : ""
  }
  const [, yyyy, mm, dd, hh, min] = match
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`
}

export function displayToIsoDateTime(display: string | undefined | null): string | null {
  if (!display) return ""
  const trimmed = display.trim()
  if (!trimmed) return ""

  // Accept pasted ISO YYYY-MM-DDTHH:mm
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{1,2}):(\d{2})/)
  if (isoMatch) {
    const year = Number(isoMatch[1])
    const month = Number(isoMatch[2])
    const day = Number(isoMatch[3])
    const hour = Number(isoMatch[4])
    const minute = Number(isoMatch[5])
    if (!isValidCalendarDate(day, month, year) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
      return null
    }
    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`
  }

  // Standard dd/mm/yyyy HH:mm
  const vnMatch = trimmed.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s+(\d{1,2}):(\d{2})$/)
  if (!vnMatch) return null
  const day = Number(vnMatch[1])
  const month = Number(vnMatch[2])
  const year = Number(vnMatch[3])
  const hour = Number(vnMatch[4])
  const minute = Number(vnMatch[5])
  if (!isValidCalendarDate(day, month, year) || hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return null
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`
}

export function formatDateTimeTyping(raw: string, prevValue: string): string {
  if (!raw) return ""

  const isoPaste = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/)
  if (isoPaste) {
    return `${isoPaste[3]}/${isoPaste[2]}/${isoPaste[1]} ${isoPaste[4]}:${isoPaste[5]}`
  }

  if (
    raw.length < prevValue.length &&
    (prevValue.endsWith("/") || prevValue.endsWith(" ") || prevValue.endsWith(":")) &&
    raw === prevValue.slice(0, -1)
  ) {
    return raw
  }

  const digits = raw.replace(/\D/g, "").slice(0, 12)
  if (digits.length <= 2) {
    if (digits.length === 2 && raw.length > prevValue.length && !raw.endsWith("/")) {
      return `${digits}/`
    }
    return digits
  }
  if (digits.length <= 4) {
    const base = `${digits.slice(0, 2)}/${digits.slice(2)}`
    if (digits.length === 4 && raw.length > prevValue.length && !raw.endsWith("/")) {
      return `${base}/`
    }
    return base
  }
  if (digits.length <= 8) {
    const base = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
    if (digits.length === 8 && raw.length > prevValue.length && !raw.endsWith(" ")) {
      return `${base} `
    }
    return base
  }
  if (digits.length <= 10) {
    const base = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)} ${digits.slice(8)}`
    if (digits.length === 10 && raw.length > prevValue.length && !raw.endsWith(":")) {
      return `${base}:`
    }
    return base
  }
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)} ${digits.slice(8, 10)}:${digits.slice(10, 12)}`
}

/**
 * Splits Tailwind layout/positioning classes (width, margin, flex item, grid span)
 * onto the outer wrapper so the input fills its wrapper cleanly without breaking caller layouts.
 */
const WRAPPER_CLASS_RE =
  /^(?:(?:sm|md|lg|xl|2xl):)?(?:w-|min-w-|max-w-|flex-\d|flex-1|flex-auto|flex-initial|flex-none|grow|shrink|col-span-|row-span-|m-|mx-|my-|mt-|mb-|ml-|mr-|self-|justify-self-)/

export function splitWrapperClasses(className?: string): {
  wrapperClasses: string
  inputClasses: string
} {
  if (!className) {
    return { wrapperClasses: "w-full", inputClasses: "" }
  }
  const tokens = className.split(/\s+/).filter(Boolean)
  const wrapper: string[] = []
  const input: string[] = []
  let hasWidthOrFlex = false

  for (const token of tokens) {
    if (WRAPPER_CLASS_RE.test(token)) {
      wrapper.push(token)
      if (/^(?:(?:sm|md|lg|xl|2xl):)?(?:w-|flex-1|flex-auto|grow)/.test(token)) {
        hasWidthOrFlex = true
      }
    } else {
      input.push(token)
    }
  }

  if (!hasWidthOrFlex) {
    wrapper.unshift("w-full")
  }

  return {
    wrapperClasses: wrapper.join(" "),
    inputClasses: input.join(" "),
  }
}

function createSyntheticChangeEvent(
  value: string,
  name?: string,
  id?: string
): React.ChangeEvent<HTMLInputElement> {
  const target = { value, name: name ?? "", id: id ?? "" } as HTMLInputElement
  return {
    target,
    currentTarget: target,
    bubbles: true,
    cancelable: false,
    defaultPrevented: false,
    eventPhase: 0,
    isTrusted: true,
    nativeEvent: new Event("change"),
    preventDefault: () => {},
    isDefaultPrevented: () => false,
    stopPropagation: () => {},
    isPropagationStopped: () => false,
    persist: () => {},
    timeStamp: Date.now(),
    type: "change",
  } as React.ChangeEvent<HTMLInputElement>
}

export interface DateInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "defaultValue"> {
  value?: string | number | readonly string[]
  defaultValue?: string | number | readonly string[]
}

export const DateInput = React.forwardRef<HTMLInputElement, DateInputProps>(
  (
    {
      className,
      value,
      defaultValue,
      onChange,
      onBlur,
      name,
      id,
      min,
      max,
      required,
      disabled,
      readOnly,
      placeholder = "dd/mm/yyyy",
      title,
      style,
      ...rest
    },
    ref
  ) => {
    const isControlled = value !== undefined
    const controlledIso = isControlled ? String(value ?? "") : undefined

    const [internalIso, setInternalIso] = React.useState<string>(() =>
      defaultValue !== undefined ? String(defaultValue ?? "") : ""
    )
    const currentIso = isControlled ? controlledIso ?? "" : internalIso

    const [textValue, setTextValue] = React.useState<string>(() => isoToDisplayDate(currentIso))
    const isFocusedRef = React.useRef(false)
    const nativeRef = React.useRef<HTMLInputElement>(null)

    // Sync external value changes when not mid-typing an incomplete value
    React.useEffect(() => {
      const formatted = isoToDisplayDate(currentIso)
      if (!isFocusedRef.current) {
        setTextValue(formatted)
      } else {
        // Also sync if external value changed programmatically (e.g., reset button or picker)
        const parsedCurrentText = displayToIsoDate(textValue)
        if (parsedCurrentText !== currentIso && formatted !== textValue) {
          setTextValue(formatted)
        }
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentIso])

    const emitIso = React.useCallback(
      (nextIso: string) => {
        if (!isControlled) {
          setInternalIso(nextIso)
        }
        onChange?.(createSyntheticChangeEvent(nextIso, name, id))
      },
      [isControlled, onChange, name, id]
    )

    const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value
      const formatted = formatDateTyping(raw, textValue)
      setTextValue(formatted)

      if (formatted === "") {
        emitIso("")
        return
      }

      if (formatted.length === 10) {
        const parsed = displayToIsoDate(formatted)
        if (parsed) {
          emitIso(parsed)
        }
      }
    }

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      isFocusedRef.current = false
      const trimmed = textValue.trim()
      if (!trimmed) {
        if (currentIso !== "") emitIso("")
        setTextValue("")
      } else {
        const parsed = displayToIsoDate(trimmed)
        if (parsed) {
          setTextValue(isoToDisplayDate(parsed))
          if (parsed !== currentIso) emitIso(parsed)
        } else {
          // Revert invalid partial text back to last valid ISO date
          setTextValue(isoToDisplayDate(currentIso))
        }
      }
      onBlur?.(e)
    }

    const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
      isFocusedRef.current = true
      rest.onFocus?.(e)
    }

    const openPicker = () => {
      if (disabled || readOnly) return
      const el = nativeRef.current
      if (!el) return
      try {
        if (typeof el.showPicker === "function") {
          el.showPicker()
        } else {
          el.focus()
          el.click()
        }
      } catch {
        el.focus()
        el.click()
      }
    }

    const handleNativeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const nextIso = e.target.value
      setTextValue(isoToDisplayDate(nextIso))
      emitIso(nextIso)
    }

    const { wrapperClasses, inputClasses } = splitWrapperClasses(className)

    return (
      <div className={cn("relative inline-flex items-center", wrapperClasses)} style={style}>
        <input
          {...rest}
          ref={ref}
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={10}
          placeholder={placeholder}
          title={title}
          value={textValue}
          required={required}
          disabled={disabled}
          readOnly={readOnly}
          onChange={handleTextChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          className={cn(inputClasses, "w-full pr-8 tabular-nums")}
        />
        {name && <input type="hidden" name={name} value={currentIso} />}
        <input
          ref={nativeRef}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          value={currentIso}
          min={min !== undefined ? String(min) : undefined}
          max={max !== undefined ? String(max) : undefined}
          disabled={disabled}
          onChange={handleNativeChange}
          className="pointer-events-none absolute right-2 bottom-0 h-px w-px opacity-0"
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled || readOnly}
          onClick={openPicker}
          aria-label="Chọn ngày từ lịch"
          className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-[#003B3A] transition-colors disabled:opacity-40 disabled:pointer-events-none"
        >
          <Calendar className="w-3.5 h-3.5" />
        </button>
      </div>
    )
  }
)
DateInput.displayName = "DateInput"

export const DateTimeInput = React.forwardRef<HTMLInputElement, DateInputProps>(
  (
    {
      className,
      value,
      defaultValue,
      onChange,
      onBlur,
      name,
      id,
      min,
      max,
      required,
      disabled,
      readOnly,
      placeholder = "dd/mm/yyyy HH:mm",
      title,
      style,
      ...rest
    },
    ref
  ) => {
    const isControlled = value !== undefined
    const controlledIso = isControlled ? String(value ?? "") : undefined

    const [internalIso, setInternalIso] = React.useState<string>(() =>
      defaultValue !== undefined ? String(defaultValue ?? "") : ""
    )
    const currentIso = isControlled ? controlledIso ?? "" : internalIso

    const [textValue, setTextValue] = React.useState<string>(() => isoToDisplayDateTime(currentIso))
    const isFocusedRef = React.useRef(false)
    const nativeRef = React.useRef<HTMLInputElement>(null)

    React.useEffect(() => {
      const formatted = isoToDisplayDateTime(currentIso)
      if (!isFocusedRef.current) {
        setTextValue(formatted)
      } else {
        const parsedCurrentText = displayToIsoDateTime(textValue)
        if (parsedCurrentText !== currentIso && formatted !== textValue) {
          setTextValue(formatted)
        }
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [currentIso])

    const emitIso = React.useCallback(
      (nextIso: string) => {
        if (!isControlled) {
          setInternalIso(nextIso)
        }
        onChange?.(createSyntheticChangeEvent(nextIso, name, id))
      },
      [isControlled, onChange, name, id]
    )

    const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const raw = e.target.value
      const formatted = formatDateTimeTyping(raw, textValue)
      setTextValue(formatted)

      if (formatted === "") {
        emitIso("")
        return
      }

      if (formatted.length === 16) {
        const parsed = displayToIsoDateTime(formatted)
        if (parsed) {
          emitIso(parsed)
        }
      }
    }

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      isFocusedRef.current = false
      const trimmed = textValue.trim()
      if (!trimmed) {
        if (currentIso !== "") emitIso("")
        setTextValue("")
      } else {
        const parsed = displayToIsoDateTime(trimmed)
        if (parsed) {
          setTextValue(isoToDisplayDateTime(parsed))
          if (parsed !== currentIso) emitIso(parsed)
        } else {
          setTextValue(isoToDisplayDateTime(currentIso))
        }
      }
      onBlur?.(e)
    }

    const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
      isFocusedRef.current = true
      rest.onFocus?.(e)
    }

    const openPicker = () => {
      if (disabled || readOnly) return
      const el = nativeRef.current
      if (!el) return
      try {
        if (typeof el.showPicker === "function") {
          el.showPicker()
        } else {
          el.focus()
          el.click()
        }
      } catch {
        el.focus()
        el.click()
      }
    }

    const handleNativeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const nextIso = e.target.value
      setTextValue(isoToDisplayDateTime(nextIso))
      emitIso(nextIso)
    }

    const { wrapperClasses, inputClasses } = splitWrapperClasses(className)

    return (
      <div className={cn("relative inline-flex items-center", wrapperClasses)} style={style}>
        <input
          {...rest}
          ref={ref}
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={16}
          placeholder={placeholder}
          title={title}
          value={textValue}
          required={required}
          disabled={disabled}
          readOnly={readOnly}
          onChange={handleTextChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          className={cn(inputClasses, "w-full pr-8 tabular-nums")}
        />
        {name && <input type="hidden" name={name} value={currentIso} />}
        <input
          ref={nativeRef}
          type="datetime-local"
          tabIndex={-1}
          aria-hidden="true"
          value={currentIso}
          min={min !== undefined ? String(min) : undefined}
          max={max !== undefined ? String(max) : undefined}
          disabled={disabled}
          onChange={handleNativeChange}
          className="pointer-events-none absolute right-2 bottom-0 h-px w-px opacity-0"
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled || readOnly}
          onClick={openPicker}
          aria-label="Chọn ngày giờ từ lịch"
          className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-[#003B3A] transition-colors disabled:opacity-40 disabled:pointer-events-none"
        >
          <Calendar className="w-3.5 h-3.5" />
        </button>
      </div>
    )
  }
)
DateTimeInput.displayName = "DateTimeInput"
