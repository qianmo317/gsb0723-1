import Mock from 'mockjs'

/**
 * mockjs@1.1.0 的 MockXMLHttpRequest.send 会同步执行
 * `JSON.stringify(convert(...))` 落盘响应，并不会 await 处理函数返回的 Promise
 * （返回 Promise 会被序列化成 `{}`）。
 *
 * 本补丁重写 send：当匹配到的 mock 处理函数返回 Promise 时，
 * 等待其 resolve 后再写入响应并派发事件，从而支持异步处理函数
 * （例如需要等待 IndexedDB 事务真正落盘完成的采收确认接口）。
 *
 * 仅当处理函数返回 Promise 时才走异步分支，普通同步处理函数行为保持不变。
 */
let patched = false

export function patchMockAsync(): void {
  if (patched) return
  const XHR = (Mock as any).XHR
  if (!XHR || !XHR.prototype) return

  const proto = XHR.prototype
  const originalSend = proto.send

  proto.send = function patchedSend(this: any, data: any) {
    // 未命中 mock 模板：交回原始实现（走原生 XHR）
    if (!this.match) {
      return originalSend.call(this, data)
    }

    const that = this
    this.custom.options.body = data
    this.setRequestHeader('X-Requested-With', 'MockXMLHttpRequest')
    this.dispatchEvent(new Event('loadstart'))

    // 处理函数只执行一次，避免有副作用的处理函数被重复调用
    const item = this.custom.template
    const options = this.custom.options
    const isFn = typeof item.template === 'function'
    const rawResult = isFn ? item.template(options) : Mock.mock(item.template)

    const finish = (body: any) => {
      that.readyState = XHR.HEADERS_RECEIVED
      that.dispatchEvent(new Event('readystatechange'))
      that.readyState = XHR.LOADING
      that.dispatchEvent(new Event('readystatechange'))

      that.status = 200
      that.statusText = 'OK'
      that.response = that.responseText = JSON.stringify(body, null, 4)

      that.readyState = XHR.DONE
      that.dispatchEvent(new Event('readystatechange'))
      that.dispatchEvent(new Event('load'))
      that.dispatchEvent(new Event('loadend'))
    }

    const isPromise = rawResult && typeof rawResult.then === 'function'

    // Promise 处理函数：等待落盘完成后再写响应；内部异常兜底为 500，避免请求悬挂
    if (isPromise) {
      const run = () => {
        Promise.resolve(rawResult)
          .then((body) => finish(body))
          .catch((err) => {
            console.error('[asyncMockPatch] mock handler rejected:', err)
            finish({ code: 500, message: '服务器内部错误', data: null })
          })
      }
      if (this.custom.async) setTimeout(run, this.custom.timeout)
      else run()
      return
    }

    // 同步处理函数：保持原始 timeout / 同步语义
    if (this.custom.async) setTimeout(() => finish(rawResult), this.custom.timeout)
    else finish(rawResult)
  }

  patched = true
}
