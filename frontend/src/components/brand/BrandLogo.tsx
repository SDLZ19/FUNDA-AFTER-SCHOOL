interface BrandLogoProps {
  className?: string;
}

export default function BrandLogo({ className = '' }: BrandLogoProps) {
  return (
    <img
      src="/assets/funda-logo.png"
      alt="Funda - The After School Programme"
      width={195}
      height={107}
      className={`block ${className}`}
    />
  );
}
