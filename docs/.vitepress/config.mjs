import { defineConfig } from 'vitepress'
import { withMermaid } from 'vitepress-plugin-mermaid'

// https://vitepress.dev/reference/site-config
export default withMermaid(defineConfig({
    title: 'Crawler Studio 文档',
    description: '多平台内容采集工作台：小红书、抖音、快手、B 站、微博、贴吧、知乎',
    lastUpdated: true,
    base: '/CrawlerStudio/',
    themeConfig: {
        editLink: {
            pattern: 'https://github.com/ZehonRyu/CrawlerStudio/tree/main/docs/:path'
        },
        search: {
            provider: 'local'
        },
        nav: [
            { text: '首页', link: '/' },
            { text: '架构', link: '/项目架构文档' },
            { text: '常见问题', link: '/常见问题' },
        ],
        sidebar: [
            {
                text: '使用指南',
                items: [
                    { text: '快速开始', link: '/' },
                    { text: '本地环境管理', link: '/原生环境管理文档' },
                    { text: 'CDP 模式使用指南', link: '/CDP模式使用指南' },
                    { text: 'IP 代理使用', link: '/代理使用' },
                    { text: '手机号登录说明', link: '/手机号登录说明' },
                    { text: '常见问题', link: '/常见问题' },
                ]
            },
            {
                text: '数据与导出',
                items: [
                    { text: '数据存储指南', link: '/data_storage_guide' },
                    { text: 'Excel 导出说明', link: '/excel_export_guide' },
                    { text: '词云图使用配置', link: '/词云图使用配置' },
                ]
            },
            {
                text: '架构设计',
                items: [
                    { text: '项目架构文档', link: '/项目架构文档' },
                    { text: '项目代码结构', link: '/项目代码结构' },
                ]
            },
        ],
        socialLinks: [
            { icon: 'github', link: 'https://github.com/ZehonRyu/CrawlerStudio' }
        ]
    }
}))
