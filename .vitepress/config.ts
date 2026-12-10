import { defineConfig } from 'vitepress'
import { registerGitHubLinkRewriter, repository } from './github_links.ts'
import { nav, sidebar } from './navigation.ts'

export default defineConfig({
  srcDir: 'docs',
  outDir: 'docs/.vitepress/dist',
  cacheDir: 'docs/.vitepress/cache',
  title: 'Origin Guard for AdonisJS',
  description: 'Header-based cross-site write checks and proxy-peer helpers for AdonisJS 7',
  base: '/oss-adonisjs-origin-guard/',
  cleanUrls: true,
  lastUpdated: true,
  rewrites: { 'README.md': 'index.md' },
  markdown: { config: registerGitHubLinkRewriter },
  transformPageData(pageData) {
    if (pageData.relativePath.startsWith('reference/api/')) {
      pageData.frontmatter.editLink = false
    }
  },
  themeConfig: {
    search: { provider: 'local' },
    socialLinks: [{ icon: 'github', link: repository }],
    editLink: { pattern: `${repository}/edit/main/docs/:path` },
    nav,
    sidebar,
  },
})
