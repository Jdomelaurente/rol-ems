'use client'

import { useEffect } from 'react'
import Header from '@/components/Header'
import Hero from '@/components/Hero'
import CheckBooking from '@/components/CheckBooking'
import Facilities from '@/components/Facilities'
import PoolHouse from '@/components/PoolHouse'
import LocationMaps from '@/components/LocationMaps'
import CTA from '@/components/CTA'
import Footer from '@/components/Footer'
import HomeSkeleton from '@/components/home/HomeSkeleton'
import { useSiteContent } from '@/context/SiteContentContext'

export default function Page() {
  const { loaded } = useSiteContent()

  useEffect(() => {
    if (!loaded) return

    const elements = document.querySelectorAll<HTMLElement>('[data-reveal]')
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible')
          observer.unobserve(entry.target)
        }
      })
    }, { threshold: 0.14, rootMargin: '0px 0px -8% 0px' })
    elements.forEach((element) => observer.observe(element))

    const parallaxElements = document.querySelectorAll<HTMLElement>('[data-parallax]')
    const parallaxCenters = new WeakMap<HTMLElement, number>()
    const measureParallax = () => {
      parallaxElements.forEach((element) => {
        const rect = element.getBoundingClientRect()
        parallaxCenters.set(element, rect.top + rect.height / 2 + window.scrollY)
      })
    }

    let ticking = false
    const updateScrollMotion = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        const scrollY = window.scrollY
        const viewCenter = window.innerHeight / 2
        parallaxElements.forEach((element) => {
          const center = parallaxCenters.get(element) ?? viewCenter
          const distance = (viewCenter - (center - scrollY)) * 0.08
          element.style.setProperty('--parallax-y', `${distance}px`)
        })
        ticking = false
      })
    }
    measureParallax()
    updateScrollMotion()
    window.addEventListener('scroll', updateScrollMotion, { passive: true })
    window.addEventListener('resize', measureParallax)
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', updateScrollMotion)
      window.removeEventListener('resize', measureParallax)
    }
  }, [loaded])

  return (
    <main className="min-h-screen overflow-hidden bg-[#FDFBF7] pt-[72px] text-[#222222]">
      <Header />
      {loaded ? (
        <>
          <Hero />
          <CheckBooking />
          <Facilities />
          <PoolHouse />
          <LocationMaps />
          <CTA />
          <Footer />
        </>
      ) : (
        <HomeSkeleton />
      )}
    </main>
  )
}