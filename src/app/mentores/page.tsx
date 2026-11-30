import type { Metadata } from 'next'

import { siteSettings } from '@/content/siteSettings'
import { mentoresTestimonials, pageMentoresContent } from '@/content/mentores'
import { buildPageMetadata } from '@/lib/metadata'

import { ClosingCta } from '../agenda/_sections/ClosingCta'
import { Beneficios } from './_sections/Beneficios'
import { Hero } from './_sections/Hero'
import { Stats } from './_sections/Stats'
import { Testimonios } from './_sections/Testimonios'
import { Why } from './_sections/Why'

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata({
    title: 'Hazte mentor de un voluntario europeo en Ferrol',
    description: 'Acompaña a gente joven de Europa que pasa entre 2 y 10 meses de voluntariado en Ferrol y ayúdala a instalarse en la ciudad. Viaja sin salir de casa.',
    path: '/mentores/',
  })
}

export default function MentoresPage() {
  const page = pageMentoresContent

  return (
    <>
      <Hero data={page} />
      <Why data={page} />
      <Beneficios data={page} />
      <Stats data={page} />
      <Testimonios intro={page.testimoniosIntro} items={mentoresTestimonials} />
      <ClosingCta data={page} siteSettings={siteSettings} />
    </>
  )
}
