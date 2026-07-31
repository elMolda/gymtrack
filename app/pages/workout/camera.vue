<template>
  <div class="screen active cam-screen">
    <div class="topbar" style="position:relative;z-index:5">
      <button class="btn-icon" style="background:rgba(0,0,0,.5);color:#fff" @click="close">
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
      </button>
      <p style="font-size:14px;font-weight:600;color:#fff">{{ mode === 'weight' ? 'Scan Weights' : 'Scan Equipment' }}</p>
      <div style="width:40px" />
    </div>

    <div class="cam-view">
      <video v-show="hasStream && !preview" ref="videoEl" autoplay playsinline />
      <img v-if="preview" :src="preview" alt="Preview">
      <div v-if="!hasStream && !preview" style="text-align:center;padding:0 32px">
        <div class="cam-frame"><div class="scan-line" /><div class="corner" /></div>
        <p class="cam-hint">{{ hint }}</p>
      </div>
      <div v-if="analyzing" class="scan-overlay">
        <div class="spinner" />
        <p style="color:#fff;font-weight:600">Analyzing...</p>
        <p style="color:var(--muted);font-size:13px;margin-top:6px">{{ status }}</p>
      </div>
    </div>

    <div class="cam-controls">
      <input ref="fileEl" type="file" accept="image/*" capture="environment" class="hidden" @change="onFile">
      <button class="shutter" @click="capture"><div class="shutter-inner" /></button>
      <button class="gallery-link" @click="fileEl?.click()">Or choose from gallery</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { fetchErrorMessage, toJpegDataUrl } from '~/utils/image'

const route = useRoute()
const { toast } = useToast()

const mode = computed(() => (route.query.mode === 'weight' ? 'weight' : 'equipment'))
const hint = computed(() =>
  mode.value === 'weight'
    ? 'Show the weight plates or stack clearly'
    : 'Point your camera at the gym machine or equipment'
)

const videoEl = ref<HTMLVideoElement | null>(null)
const fileEl = ref<HTMLInputElement | null>(null)
const preview = ref<string | null>(null)
const hasStream = ref(false)
const analyzing = ref(false)
const status = ref('Detecting exercise')
let stream: MediaStream | null = null

onMounted(async () => {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
    if (videoEl.value) {
      videoEl.value.srcObject = stream
      hasStream.value = true
    }
  } catch {
    // gallery fallback
  }
})

onBeforeUnmount(() => stopCamera())

function stopCamera() {
  stream?.getTracks().forEach((t) => t.stop())
  stream = null
  hasStream.value = false
}

function close() {
  stopCamera()
  if (mode.value === 'weight') navigateTo('/workout/confirm')
  else navigateTo('/workout')
}

async function capture() {
  if (!videoEl.value?.srcObject) {
    fileEl.value?.click()
    return
  }
  const canvas = document.createElement('canvas')
  canvas.width = videoEl.value.videoWidth
  canvas.height = videoEl.value.videoHeight
  canvas.getContext('2d')!.drawImage(videoEl.value, 0, 0)
  const raw = canvas.toDataURL('image/jpeg', 0.92)
  try {
    const { dataUrl, mimeType } = await toJpegDataUrl(raw)
    preview.value = dataUrl
    await process(dataUrl, mimeType)
  } catch (e: unknown) {
    toast(fetchErrorMessage(e, 'Could not process photo'))
  }
}

async function onFile(e: Event) {
  const file = (e.target as HTMLInputElement).files?.[0]
  if (!file) return
  try {
    status.value = 'Preparing photo...'
    analyzing.value = true
    const { dataUrl, mimeType } = await toJpegDataUrl(file)
    preview.value = dataUrl
    await process(dataUrl, mimeType)
  } catch (err: unknown) {
    analyzing.value = false
    toast(fetchErrorMessage(err, 'Could not read that image. Try a JPG or PNG.'))
  } finally {
    if (fileEl.value) fileEl.value.value = ''
  }
}

async function process(dataUrl: string, mimeType = 'image/jpeg') {
  stopCamera()
  analyzing.value = true
  status.value = mode.value === 'weight' ? 'Detecting weight...' : 'Detecting exercise...'
  try {
    const res = await $fetch<{
      mode: string
      result: Record<string, unknown>
    }>('/api/vision/detect', {
      method: 'POST',
      body: { imageBase64: dataUrl, mimeType, mode: mode.value }
    })

    if (mode.value === 'equipment') {
      sessionStorage.setItem(
        'gt_pending_exercise',
        JSON.stringify({
          photo: dataUrl,
          name: res.result.exerciseName,
          weight: res.result.weight,
          weightUnit: res.result.weightUnit,
          hasWeight: res.result.hasWeight,
          confidence: res.result.confidence,
          provider: res.result.provider
        })
      )
      await navigateTo('/workout/confirm')
    } else {
      const pending = JSON.parse(sessionStorage.getItem('gt_pending_exercise') || '{}')
      pending.weight = res.result.weight
      pending.weightUnit = res.result.weightUnit
      pending.weightPhoto = dataUrl
      sessionStorage.setItem('gt_pending_exercise', JSON.stringify(pending))
      await navigateTo('/workout/confirm')
    }
  } catch (e: unknown) {
    toast(fetchErrorMessage(e, 'Detection failed'))
    analyzing.value = false
  }
}
</script>
