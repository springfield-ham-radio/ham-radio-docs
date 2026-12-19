import { defineConfig } from 'vitepress'
import { withMermaid } from 'vitepress-plugin-mermaid'

export default withMermaid(defineConfig({
  srcDir: "docs",
  base: "/ham-radio-docs/",

  // Mermaid 12 defaults layout to "elk". Under Vite, elkjs's CJS bundle has no
  // default export, so render() throws. The plugin calls render() without a
  // container, and on that throw Mermaid leaves a "Syntax error in text" SVG
  // on document.body. VitePress keeps body nodes across client navigations, so
  // the SVG shows up on every later page. dagre skips that import.
  // suppressErrorRendering removes the temporary body node if a diagram still
  // fails. The vp-mermaid class is not ".mermaid", so startOnLoad cannot pick
  // up the empty placeholder before the Vue component renders.
  mermaid: {
    startOnLoad: false,
    suppressErrorRendering: true,
    securityLevel: 'loose',
    layout: 'dagre',
  },
  mermaidPlugin: {
    class: 'vp-mermaid',
  },

  title: "HamBench",
  description:
    "HamBench is a free MIT-licensed desktop app for amateur radio memory, live CAT, repeater libraries, and APRS on macOS, Windows, and Linux.",

  appearance: true,

  sitemap: {
    hostname: 'https://springfield-ham-radio.github.io/ham-radio-docs/',
  },

  transformHead({ pageData }) {
    const isLanding = pageData.relativePath === 'index.md'
    if (!isLanding) {
      return []
    }

    const origin = 'https://springfield-ham-radio.github.io'
    const canonical = `${origin}/ham-radio-docs/`
    const ogImage = `${origin}/ham-radio-docs/og.png`
    const description =
      pageData.description ??
      'HamBench is a free MIT-licensed desktop app for amateur radio memory, live CAT, repeater libraries, and APRS on macOS, Windows, and Linux.'

    return [
      ['link', { rel: 'canonical', href: canonical }],
      ['meta', { property: 'og:title', content: 'HamBench' }],
      ['meta', { property: 'og:description', content: description }],
      ['meta', { property: 'og:type', content: 'website' }],
      ['meta', { property: 'og:url', content: canonical }],
      ['meta', { property: 'og:image', content: ogImage }],
      ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
      ['meta', { name: 'twitter:title', content: 'HamBench' }],
      ['meta', { name: 'twitter:description', content: description }],
      ['meta', { name: 'twitter:image', content: ogImage }],
      [
        'script',
        {
          type: 'application/ld+json',
        },
        JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'SoftwareApplication',
          name: 'HamBench',
          applicationCategory: 'DesktopApplication',
          operatingSystem: 'macOS, Windows, Linux',
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
          license: 'https://opensource.org/licenses/MIT',
          author: { '@type': 'Person', name: 'Bryan Hunt', alternateName: 'KF5UFJ' },
          downloadUrl: 'https://github.com/springfield-ham-radio/ham-radio-ui/releases/latest',
          description,
          url: canonical,
        }),
      ],
    ]
  },

  themeConfig: {
    nav: [
      { text: 'Download', link: '/#download' },
      { text: 'Supported radios', link: '/#supported-radios' },
      { text: 'User Guide', link: '/guide/' },
      { text: 'Manufacturers', link: '/developer/for-manufacturers' },
      { text: 'Developer', link: '/developer/' }
    ],

    sidebar: {
      '/guide/': [
        {
          text: 'User Guide',
          items: [
            { text: 'Overview', link: '/guide/' },
            { text: "What's new", link: '/guide/whats-new' },
            { text: 'Install HamBench', link: '/guide/getting-started' },
            { text: 'Install radios', link: '/guide/install-radios' },
            { text: 'Install a beta driver', link: '/guide/beta-driver' },
            { text: 'Read and write memory', link: '/guide/radio' },
            { text: "Radio won't connect", link: '/guide/radio-wont-connect' },
            { text: 'Live CAT', link: '/guide/cat' },
            { text: 'Station log', link: '/guide/log' },
            { text: 'Channel library', link: '/guide/channels' },
            { text: 'Stations & antennas', link: '/guide/antennas' },
            {
              text: 'Sniffer',
              collapsed: false,
              items: [
                { text: 'Overview', link: '/guide/sniffer' },
                { text: 'Local (this computer)', link: '/guide/sniffer-local' },
                { text: 'Remote (SSH)', link: '/guide/sniffer-remote' },
                { text: 'Remote: Raspberry Pi example', link: '/guide/sniffer-remote-raspberry-pi' },
                { text: 'Windows virtual COM', link: '/guide/sniffer-windows-virtual-com' }
              ]
            },
            { text: 'License privileges', link: '/guide/license' }
          ]
        }
      ],
      '/developer/': [
        {
          text: 'Start here',
          items: [
            { text: 'Overview', link: '/developer/' },
            { text: 'For radio manufacturers', link: '/developer/for-manufacturers' },
            { text: 'Architecture overview', link: '/developer/architecture-overview' },
            { text: 'Architecture reference', link: '/developer/architecture' },
            { text: 'Development guide', link: '/developer/development-guide' },
            { text: 'Architecture decisions', link: '/developer/adr/' }
          ]
        },
        {
          text: 'Radio modules',
          items: [
            { text: 'Build a radio driver', link: '/developer/build-a-radio-driver' },
            { text: 'Module layout', link: '/developer/radio-module-dev' },
            { text: 'Driver editor', link: '/developer/driver-editor' },
            { text: 'Config reference', link: '/developer/config-reference' },
            { text: 'Test a driver', link: '/developer/testing-a-radio-driver' },
            { text: 'Publish a module', link: '/developer/publishing-modules' },
            { text: 'Build a beta driver', link: '/developer/beta-driver' },
            { text: 'Third-party drivers', link: '/developer/third-party-drivers' }
          ]
        },
        {
          text: 'Protocols',
          collapsed: false,
          items: [
            { text: 'Overview', link: '/developer/protocols/' },
            { text: 'Protocol DSL', link: '/developer/protocols/dsl' },
            { text: 'Memory-map DSL', link: '/developer/protocols/memory-map' }
          ]
        },
        {
          text: 'More',
          items: [
            { text: 'License lookup API', link: '/developer/license-lookup' },
            { text: 'Documentation standards', link: '/developer/documentation' }
          ]
        }
      ]
    },

    socialLinks: [
      { icon: 'github', link: 'https://github.com/springfield-ham-radio' }
    ]
  }
}))
