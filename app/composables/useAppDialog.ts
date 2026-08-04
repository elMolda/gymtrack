export type AppDialogMode = 'confirm' | 'prompt' | 'actions'

export type AppDialogAction = {
  id: string
  label: string
  danger?: boolean
}

export type AppDialogState = {
  open: boolean
  mode: AppDialogMode
  title: string
  message: string
  confirmLabel: string
  cancelLabel: string
  danger: boolean
  inputValue: string
  inputLabel: string
  inputType: string
  inputMode: string
  actions: AppDialogAction[]
}

type Resolver = (value: boolean | string | null) => void

const EMPTY: AppDialogState = {
  open: false,
  mode: 'confirm',
  title: '',
  message: '',
  confirmLabel: 'Confirm',
  cancelLabel: 'Cancel',
  danger: false,
  inputValue: '',
  inputLabel: '',
  inputType: 'text',
  inputMode: 'text',
  actions: []
}

export function useAppDialog() {
  const state = useState<AppDialogState>('app-dialog', () => ({ ...EMPTY }))
  const resolver = useState<Resolver | null>('app-dialog-resolver', () => null)

  function settle(value: boolean | string | null) {
    const resolve = resolver.value
    resolver.value = null
    state.value = { ...EMPTY }
    resolve?.(value)
  }

  function askConfirm(options: {
    title: string
    message?: string
    confirmLabel?: string
    cancelLabel?: string
    danger?: boolean
  }): Promise<boolean> {
    if (resolver.value) settle(false)
    return new Promise((resolve) => {
      resolver.value = (value) => resolve(Boolean(value))
      state.value = {
        ...EMPTY,
        open: true,
        mode: 'confirm',
        title: options.title,
        message: options.message || '',
        confirmLabel: options.confirmLabel || 'Confirm',
        cancelLabel: options.cancelLabel || 'Cancel',
        danger: Boolean(options.danger)
      }
    })
  }

  function askPrompt(options: {
    title: string
    message?: string
    value?: string
    inputLabel?: string
    inputType?: string
    inputMode?: string
    confirmLabel?: string
    cancelLabel?: string
  }): Promise<string | null> {
    if (resolver.value) settle(null)
    return new Promise((resolve) => {
      resolver.value = (value) => resolve(typeof value === 'string' ? value : null)
      state.value = {
        ...EMPTY,
        open: true,
        mode: 'prompt',
        title: options.title,
        message: options.message || '',
        confirmLabel: options.confirmLabel || 'Save',
        cancelLabel: options.cancelLabel || 'Cancel',
        inputValue: options.value ?? '',
        inputLabel: options.inputLabel || '',
        inputType: options.inputType || 'text',
        inputMode: options.inputMode || 'text'
      }
    })
  }

  function askActions(options: {
    title: string
    message?: string
    actions: AppDialogAction[]
    cancelLabel?: string
  }): Promise<string | null> {
    if (resolver.value) settle(null)
    return new Promise((resolve) => {
      resolver.value = (value) => resolve(typeof value === 'string' ? value : null)
      state.value = {
        ...EMPTY,
        open: true,
        mode: 'actions',
        title: options.title,
        message: options.message || '',
        cancelLabel: options.cancelLabel || 'Cancel',
        actions: options.actions
      }
    })
  }

  function setInputValue(value: string) {
    state.value = { ...state.value, inputValue: value }
  }

  function accept() {
    if (!state.value.open) return
    if (state.value.mode === 'prompt') {
      settle(state.value.inputValue)
      return
    }
    if (state.value.mode === 'actions') return
    settle(true)
  }

  function chooseAction(id: string) {
    if (!state.value.open || state.value.mode !== 'actions') return
    settle(id)
  }

  function dismiss() {
    if (!state.value.open) return
    settle(state.value.mode === 'confirm' ? false : null)
  }

  return {
    state,
    askConfirm,
    askPrompt,
    askActions,
    setInputValue,
    accept,
    chooseAction,
    dismiss
  }
}
