<script setup lang="ts">
import { computed, ref } from 'vue'
import { withBase } from 'vitepress'
import releaseData from '../data/release.json'
import radioCatalogData from '../data/radio-catalog.json'
import LandingEnlargeableShot from './LandingEnlargeableShot.vue'
import LandingLightbox, { type LightboxPayload } from './LandingLightbox.vue'
import './landing.css'

type DownloadLink = { shortLabel: string; fileName: string; url: string; label?: string }

type ReleaseData = {
  fallback: boolean
  version: string | null
  releasesPage: string
  groups: Record<string, DownloadLink[]>
}

const release = releaseData as ReleaseData

type CatalogRadio = {
  id: string
  manufacturer: string
  model: string
  description?: string
  driverVersion: string | null
  tier?: string
  tags: string[]
}

type RadioCatalogData = {
  fallback: boolean
  catalogUrl: string
  schemaVersion: number | null
  manufacturers: Array<{ name: string; radios: CatalogRadio[] }>
  radioCount: number
}

const radioCatalog = radioCatalogData as RadioCatalogData

const driverAuthoringHref = withBase('/developer/build-a-radio-driver')

function displayModelName(manufacturer: string, model: string) {
  const prefix = `${manufacturer} `
  return model.startsWith(prefix) ? model.slice(prefix.length) : model
}

const downloadVersionLabel = computed(() =>
  release.fallback || !release.version ? 'latest release' : `HamBench ${release.version}`,
)

const features = [
  {
    id: 'radio',
    kicker: 'Read and write memory',
    title: 'Program the radio you own',
    body: 'Open a card for each radio, read or write clone memory, edit channels in place, and keep JSON memory files on disk. Baofeng UV-5R and Kenwood TH-F6, TH-D74, and TM-D710A ship as installable JSON modules from the official catalog.',
    image: 'landing-radio-hero-1600x1000.png',
    alt: 'HamBench editing a channel in radio memory',
    guide: { text: 'Read and write memory', href: '/guide/radio' },
  },
  {
    id: 'channels',
    kicker: 'Channel library',
    title: 'Repeaters, distance, and linked-system badges',
    body: 'Import RepeaterBook or CHIRP CSV exports you already downloaded, keep a portable library, sort by straight-line distance from a start point, and spot AllStar, EchoLink, IRLP, and WIRES from the modes text. Trip groups take a route export and show stops on the map.',
    image: 'landing-channels-1600x1000.png',
    alt: 'HamBench Channels page with Austin repeaters, Distance column, and linked-system badges',
    guide: { text: 'Channel library', href: '/guide/channels' },
  },
  {
    id: 'map',
    kicker: 'Map',
    title: 'Trip repeaters on a live map',
    body: 'Plot located library channels and repeaters, filter by band and on-air status, and draw a dashed trip line through each stop. Distance rings and popups stay in sync with the table.',
    image: 'landing-map-1600x1000.png',
    alt: 'HamBench Map page with repeater pins and a trip route',
    guide: { text: 'Channel library', href: '/guide/channels' },
  },
  {
    id: 'aprs',
    kicker: 'APRS',
    title: 'Station map, messaging, and KISS beacons',
    body: 'On Kenwood TM-D710 cards, HamBench decodes the control-head COM feed, maps heard stations, carries on host messaging, and can send position beacons when you choose. TH-D74 uses KISS on the programming port.',
    image: 'landing-aprs-map-1600x1000.png',
    alt: 'HamBench APRS map with heard stations',
    secondImage: 'landing-aprs-messages-1600x1000.png',
    secondAlt: 'HamBench APRS message list',
    guide: {
      text: 'APRS guide',
      href: 'https://github.com/springfield-ham-radio/ham-radio-ui/blob/main/docs/aprs.md',
      external: true,
    },
  },
  {
    id: 'backups',
    kicker: 'Backups',
    title: 'Radio image backups and restore',
    body: 'Successful reads can store a timestamped image backup. Preferences lists every backup with manufacturer, model, and kind, and restore puts the image back on an open radio card.',
    image: 'landing-backups-1600x1000.png',
    alt: 'HamBench Preferences backups list',
    guide: { text: 'Read and write memory', href: '/guide/radio' },
  },
]

const alsoInTheApp = [
  { text: 'Live CAT', href: '/guide/cat' },
  { text: 'Station log', href: '/guide/log' },
  { text: 'Install radios', href: '/guide/install-radios' },
  { text: 'License privileges', href: '/guide/license' },
  { text: 'Sniffer', href: '/guide/sniffer' },
  { text: 'Developer docs', href: '/developer/' },
]

function shotSrc(fileName: string) {
  return withBase(`/landing/${fileName}`)
}

function guideHref(feature: (typeof features)[number]) {
  const guide = feature.guide as { href: string; external?: boolean }
  return guide.external ? guide.href : withBase(guide.href)
}

const lightbox = ref<LightboxPayload | null>(null)

function openLightbox(payload: LightboxPayload) {
  lightbox.value = payload
}

</script>

<template>
  <div class="hb-landing">
    <section class="hb-hero" aria-labelledby="hb-hero-title">
      <div class="hb-hero__copy">
        <p class="hb-eyebrow">Open source · MIT · Bryan Hunt, KF5UFJ</p>
        <h1 id="hb-hero-title" class="hb-hero__title">HamBench</h1>
        <p class="hb-hero__lead">
          Desktop app for amateur radio memory, live CAT, a portable repeater library, and APRS on the radios you install.
        </p>
        <div class="hb-hero__actions">
          <a class="hb-btn hb-btn--primary" :href="withBase('/#download')">Download</a>
          <a class="hb-btn hb-btn--ghost" :href="withBase('/guide/')">User guide</a>
        </div>
        <p class="hb-hero__note">
          Installers are
          <a :href="withBase('/guide/getting-started#unsigned-builds')">unsigned</a>
          on macOS and Windows. The file is intact; follow the guide for Gatekeeper and SmartScreen.
        </p>
      </div>
      <figure class="hb-hero__shot">
        <LandingEnlargeableShot
          :src="shotSrc('landing-radio-1600x1000.png')"
          alt="HamBench Radio page with channel memory loaded on a fixture radio"
          loading="eager"
          @enlarge="openLightbox"
        />
      </figure>
    </section>

    <section id="download" class="hb-download" aria-labelledby="hb-download-title">
      <div class="hb-download__head">
        <h2 id="hb-download-title">
          Download {{ downloadVersionLabel }}
          <span class="hb-download__whats-new">
            · <a :href="withBase('/guide/whats-new')">What's new</a>
          </span>
        </h2>
        <p>
          Pick the installer for your system, or open
          <a :href="release.releasesPage" rel="noopener noreferrer">all files on GitHub Releases</a>.
        </p>
      </div>

      <div v-if="release.fallback" class="hb-download__fallback">
        <a class="hb-btn hb-btn--primary" :href="release.releasesPage" rel="noopener noreferrer">
          Get HamBench from GitHub Releases
        </a>
      </div>

      <div v-else class="hb-download__grid">
        <div v-for="(links, platform) in release.groups" :key="platform" class="hb-download__card">
          <h3>{{ platform }}</h3>
          <ul>
            <li v-for="link in links" :key="link.url">
              <a
                :href="link.url"
                :title="link.fileName ?? link.label"
                rel="noopener noreferrer"
              >
                <span class="hb-download__short">{{ link.shortLabel ?? link.label }}</span>
                <span v-if="link.fileName" class="hb-download__file">{{ link.fileName }}</span>
              </a>
            </li>
          </ul>
        </div>
      </div>

      <p class="hb-download__note">
        Packaged builds check for updates in the background. Linux arm64 builds suit 64-bit Raspberry Pi OS.
        <a :href="withBase('/guide/getting-started#unsigned-builds')">Unsigned builds</a>
        — hobby project, no Apple or Microsoft code signing yet.
      </p>
    </section>

    <section id="supported-radios" class="hb-radios" aria-labelledby="hb-radios-title">
      <div class="hb-radios__head">
        <h2 id="hb-radios-title">Supported radios</h2>
        <p>
          Official drivers from the
          <a
            href="https://github.com/springfield-ham-radio/radio-module-catalog"
            rel="noopener noreferrer"
          >radio module catalog</a>.
          Capabilities come from each driver’s published config.
        </p>
        <p v-if="radioCatalog.fallback" class="hb-radios__stale">
          Catalog sync was unavailable at build time; showing the last good list.
        </p>
      </div>

      <div class="hb-radios__grid">
        <article
          v-for="group in radioCatalog.manufacturers"
          :key="group.name"
          class="hb-radios__card"
          :aria-labelledby="`hb-radios-${group.name}`"
        >
          <h3 :id="`hb-radios-${group.name}`">{{ group.name }}</h3>
          <ul class="hb-radios__list">
            <li v-for="radio in group.radios" :key="radio.id">
              <div class="hb-radios__model">
                <span class="hb-radios__name">{{ displayModelName(group.name, radio.model) }}</span>
                <span v-if="radio.driverVersion" class="hb-radios__badge">
                  driver {{ radio.driverVersion }}
                </span>
              </div>
              <p v-if="radio.description" class="hb-radios__desc">{{ radio.description }}</p>
              <div
                v-if="radio.tags.length"
                class="hb-radios__tags"
                role="list"
                aria-label="Capabilities"
              >
                <span
                  v-for="tag in radio.tags"
                  :key="tag"
                  class="hb-radios__tag"
                  role="listitem"
                >
                  {{ tag }}
                </span>
              </div>
            </li>
          </ul>
        </article>
      </div>

      <div class="hb-radios__cta">
        <h3>Add your own radio</h3>
        <p>
          HamBench drivers are JSON modules. Start with the driver authoring guide, then publish through the catalog
          workflow when you are ready.
        </p>
        <a class="hb-btn hb-btn--ghost" :href="driverAuthoringHref">Build a radio driver</a>
      </div>
    </section>

    <section
      v-for="(feature, index) in features"
      :key="feature.id"
      class="hb-feature"
      :class="{ 'hb-feature--reverse': index % 2 === 1 }"
      :aria-labelledby="`hb-feature-${feature.id}`"
    >
      <div class="hb-feature__copy">
        <p class="hb-eyebrow">{{ feature.kicker }}</p>
        <h2 :id="`hb-feature-${feature.id}`">{{ feature.title }}</h2>
        <p>{{ feature.body }}</p>
        <a
          class="hb-link"
          :href="guideHref(feature)"
          :rel="(feature.guide as { external?: boolean }).external ? 'noopener noreferrer' : undefined"
        >
          {{ feature.guide.text }} →
        </a>
      </div>
      <div class="hb-feature__shots" :class="{ 'hb-feature__shots--pair': feature.secondImage }">
        <figure>
          <LandingEnlargeableShot
            :src="shotSrc(feature.image)"
            :alt="feature.alt"
            @enlarge="openLightbox"
          />
        </figure>
        <figure v-if="feature.secondImage">
          <LandingEnlargeableShot
            :src="shotSrc(feature.secondImage)"
            :alt="feature.secondAlt ?? ''"
            @enlarge="openLightbox"
          />
        </figure>
      </div>
    </section>

    <section class="hb-also" aria-labelledby="hb-also-title">
      <h2 id="hb-also-title">Also in the app</h2>
      <ul class="hb-also__list">
        <li v-for="item in alsoInTheApp" :key="item.href">
          <a :href="withBase(item.href)">{{ item.text }}</a>
        </li>
      </ul>
    </section>

    <footer class="hb-footer">
      <p>
        MIT License · Copyright © 2026 Bryan Hunt, KF5UFJ
      </p>
      <nav class="hb-footer__nav" aria-label="Site links">
        <a :href="withBase('/guide/')">User guide</a>
        <a :href="withBase('/developer/')">Developer docs</a>
        <a href="https://github.com/springfield-ham-radio/ham-radio-ui" rel="noopener noreferrer">GitHub</a>
        <a :href="release.releasesPage" rel="noopener noreferrer">Releases</a>
      </nav>
    </footer>

    <LandingLightbox v-model="lightbox" />
  </div>
</template>
