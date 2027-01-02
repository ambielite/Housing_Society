export function goToDemo() {
  if (window.location.hash !== '#demo') {
    window.location.hash = '#demo'
  }

  let attempts = 0
  const focusDemoName = () => {
    const demoForm = document.querySelector('.demo-form')
    const nameInput = demoForm?.querySelector('input[name="name"]')

    if (demoForm && nameInput) {
      document.getElementById('demo')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      window.requestAnimationFrame(() => nameInput.focus({ preventScroll: true }))
      return
    }

    if (attempts < 120) {
      attempts += 1
      window.requestAnimationFrame(focusDemoName)
    }
  }

  window.requestAnimationFrame(focusDemoName)
}
