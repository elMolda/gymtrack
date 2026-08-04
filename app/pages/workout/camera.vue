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
      <div v-if="!hasStream && !preview" class="cam-empty">
        <div class="cam-frame"><div class="scan-line" /><div class="corner" /></div>
        <p class="cam-hint">{{ emptyHint }}</p>
        <div v-if="cameraDenied" class="cam-denied">
          <button type="button" class="btn btn-brand cam-denied-btn" @click="openGallery">Choose from gallery</button>
          <button type="button" class="btn btn-ghost cam-denied-btn" @click="requestCamera">Try camera again</button>
        </div>
      </div>
      <div v-if="analyzing" class="scan-overlay">
        <div class="spinner" />
        <p style="color:#fff;font-weight:600">Analyzing...</p>
        <p style="color:var(--muted);font-size:13px;margin-top:6px">{{ status }}</p>
      </div>
    </div>

    <div class="cam-controls">
      <input ref="fileEl" type="file" accept="image/*" class="hidden" @change="onFile">
      <button class="shutter" :disabled="analyzing" @click="onShutter"><div class="shutter-inner" /></button>
      <button class="gallery-link" :disabled="analyzing" @click="pickSource">Add a photo</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { fetchErrorMessage, toJpegDataUrl } from '~/utils/image'

const route = useRoute()
const { toast } = useToast()
const { askActions } = useAppDialog()

const mode = computed(() => (route.query.mode === 'weight' ? 'weight' : 'equipment'))
const emptyHint = computed(() => {
  if (cameraDenied.value) return 'Camera access is off. You can still upload a photo from your gallery.'
  return mode.value === 'weight'
    ? 'Show the weight plates or stack clearly'
    : 'Point your camera at the gym machine or equipment'
})

const videoEl = ref<HTMLVideoElement | null>(null)
const fileEl = ref<HTMLInputElement | null>(null)
const preview = ref<string | null>(null)
const hasStream = ref(false)
const cameraDenied = ref(false)
const analyzing = ref(false)
const status = ref('Detecting exercise')
let stream: MediaStream | null = null

onMounted(() => {
  requestCamera()
})

onBeforeUnmount(() => stopCamera())

async function requestCamera() {
  cameraDenied.value = false
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
    await nextTick()
    if (videoEl.value) {
      videoEl.value.srcObject = stream
      hasStream.value = true
    }
  } catch {
    stopCamera()
    cameraDenied.value = true
  }
}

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

function openGallery() {
  fileEl.value?.click()
}

async function pickSource() {
  const actions = hasStream.value
    ? [
        { id: 'capture', label: 'Take photo' },
        { id: 'gallery', label: 'Choose from gallery' }
      ]
    : [{ id: 'gallery', label: 'Choose from gallery' }]

  const choice = await askActions({
    title: 'Add a photo',
    message: mode.value === 'weight' ? 'Capture the weight stack or plates' : 'Capture the equipment',
    actions
  })

  if (choice === 'capture') await captureFromCamera()
  else if (choice === 'gallery') openGallery()
}

async function onShutter() {
  if (hasStream.value) {
    await captureFromCamera()
    return
  }
  await pickSource()
}

async function captureFromCamera() {
  if (!videoEl.value?.srcObject) {
    await pickSource()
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

<style scoped>
.cam-empty {
  text-align: center;
  padding: 0 32px;
}
.cam-denied {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 20px;
}
.cam-denied-btn {
  max-width: 280px;
  margin: 0 auto;
}
</style>
