export function useToast() {
  const toastMsg = useState<string | null>('toast', () => null)
  let timer: ReturnType<typeof setTimeout> | null = null

  function toast(msg: string) {
    toastMsg.value = msg
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      toastMsg.value = null
    }, 2500)
  }

  return { toast }
}
