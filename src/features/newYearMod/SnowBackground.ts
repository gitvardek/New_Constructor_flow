import snowPoster from './snow-still.gif'
import './snowBackground.css'

const BACKGROUND_COLOR = '#27415b'

export class SnowBackground {
  private readonly element = document.createElement('div')
  private readonly poster = new Image()

  constructor(container: HTMLElement) {
    this.element.className = 'new-year-snow-background'
    this.element.setAttribute('aria-hidden', 'true')
    this.element.style.backgroundColor = BACKGROUND_COLOR
    this.poster.src = snowPoster
    container.prepend(this.element)
  }

  /** Добавляет статичный кадр снега в PNG-снимок сцены. */
  paint(context: CanvasRenderingContext2D, width: number, height: number, pixelRatio: number): void {
    context.save()
    context.scale(pixelRatio, pixelRatio)
    const pattern = this.poster.complete && this.poster.naturalWidth
      ? context.createPattern(this.poster, 'repeat')
      : null
    context.fillStyle = pattern ?? BACKGROUND_COLOR
    context.fillRect(0, 0, width / pixelRatio, height / pixelRatio)
    context.restore()
  }

  dispose(): void {
    this.element.remove()
  }
}
