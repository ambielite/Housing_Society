import termsOfUse from '../data/termsOfUseContent.json'
import Breadcrumbs from '../components/Breadcrumbs.jsx'

export default function TermsOfUse() {
  const termsText = typeof termsOfUse === 'string' ? termsOfUse : termsOfUse.value
  const blocks = termsText
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .slice(2)

  return (
    <main className="about-page privacy-page terms-page">
      <Breadcrumbs items={[{ label: 'Home', href: '#home' }, { label: 'Terms of use' }]} />
      <section className="about-hero">
        <div className="about-copy page-width">
          <h1>Terms of Use</h1>
          <p className="about-lead">Please read these terms carefully before using the ShubhaNivas website or services.</p>
        </div>
      </section>
      <article className="privacy-content page-width">
        <p className="terms-effective-date"></p>
        {blocks.map((block, index) => {
          if (/^\d+\.\s+/.test(block)) return <h2 key={index}>{block}</h2>
          if (/^\d+\.\d+$/.test(block)) return <h3 className="terms-subheading" key={index}>{block}</h3>
          if (block.startsWith('You have read these Terms of Use')) {
            return <p className="privacy-final-notice" key={index}>{block}</p>
          }
          return <p key={index}>{block}</p>
        })}
      </article>
    </main>
  )
}
