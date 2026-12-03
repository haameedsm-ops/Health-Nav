const logoAssets = {
  horizontal: '/healthnav-logo.svg',
  light: '/healthnav-logo-light.svg',
  icon: '/healthnav-icon.svg',
};

export default function HealthNavLogo({ variant = 'horizontal', className = '' }) {
  const asset = logoAssets[variant] || logoAssets.horizontal;
  const logoClass = `healthnav-logo healthnav-logo--${variant} ${className}`.trim();

  return <img className={logoClass} src={asset} alt="HealthNav" />;
}
