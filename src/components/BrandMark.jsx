import logoSvg from '../assets/logo.svg'

export function BrandMark({ href = '/', ...props }) {
  return (
    <a className="brand-mark" href={href} {...props}>
      <img src={logoSvg} width={28} height={28} alt="" />
      <span>Capstone Tracker</span>
    </a>
  )
}
