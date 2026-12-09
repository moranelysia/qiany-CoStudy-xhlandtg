// 这些文件由 Vite 处理，TS 只需要知道它们能作为副作用导入
declare module '*.css'
declare module '*.css?raw' {
  const css: string
  export default css
}
declare module '*.scss'
declare module '*.png'
declare module '*.jpg'
declare module '*.svg'
declare module '*?worker&inline' {
  const factory: new () => Worker
  export default factory
}
