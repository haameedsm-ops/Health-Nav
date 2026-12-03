import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowRight,
  BadgeCheck,
  Building2,
  CheckCircle2,
  HeartPulse,
  Search,
  Scale,
  ShieldCheck,
  Stethoscope,
  Zap,
} from 'lucide-react';

const steps = [
  {
    number: '01',
    title: 'Search',
    description: 'Find hospitals and healthcare options by location, specialty or name.',
    icon: Search,
  },
  {
    number: '02',
    title: 'Compare',
    description: 'Review available doctors, departments, services and pricing information.',
    icon: Scale,
  },
  {
    number: '03',
    title: 'Choose',
    description: 'Use the information that matters to you to decide what to explore next.',
    icon: CheckCircle2,
  },
];

const discoveryOptions = [
  {
    title: 'Hospital discovery',
    description: 'Explore hospital profiles, locations, and the care information they publish.',
    icon: Building2,
  },
  {
    title: 'Doctor discovery',
    description: 'Browse healthcare professionals, specialties, and public profile details.',
    icon: Stethoscope,
  },
  {
    title: 'Transparent service information',
    description: 'Review available service and pricing details to support your own comparisons.',
    icon: Scale,
  },
  {
    title: 'Professional verification',
    description: 'Credential status is shown as verified only after a platform review.',
    icon: BadgeCheck,
  },
];

export default function MarketingHomePage() {
  return (
    <div className="marketing-home">
      <section className="marketing-hero" id="about">
        <div className="marketing-hero__art">
          <figure>
            <img
              src="/images/healthnav-hospital-interior.jpg"
              alt="Bright modern hospital lobby with a reception desk and wayfinding signage"
              fetchPriority="high"
            />
          </figure>
        </div>
        <div className="marketing-hero__inner">
          <div className="marketing-hero__copy">
            <p className="marketing-eyebrow">Healthcare discovery, made clearer</p>
            <h1>
              Find the Right Hospital.
              <span>Get the Right Care.</span>
            </h1>
            <p className="marketing-hero__description">
              Discover hospitals, explore doctors and compare healthcare services
              to make more informed decisions about your care.
            </p>
            <div className="marketing-hero__actions">
              <Link to="/register" className="ui-btn ui-btn--primary ui-btn--lg">
                Get Started <ArrowRight size={17} aria-hidden="true" />
              </Link>
              <a href="#how-it-works" className="marketing-hero__secondary">
                Learn More <ArrowDown size={17} aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
        <div className="marketing-trust" aria-label="HealthNav values">
          <div className="marketing-trust__inner">
            <div><ShieldCheck size={36} aria-hidden="true" /><span>Trusted<br />Information</span></div>
            <div><Zap size={36} aria-hidden="true" /><span>Easy Discovery</span></div>
            <div><HeartPulse size={38} aria-hidden="true" /><span>Better Healthcare Decisions</span></div>
          </div>
        </div>
      </section>

      <section className="marketing-section marketing-steps" id="how-it-works">
        <div className="marketing-section__heading">
          <p className="marketing-eyebrow">A simple place to start</p>
          <h2>How HealthNav Works</h2>
          <p>Explore information at your own pace and find the details that support your decision.</p>
        </div>
        <div className="marketing-steps__grid">
          {steps.map(({ number, title, description, icon: Icon }) => (
            <article className="marketing-step" key={number}>
              <div className="marketing-step__top">
                <span className="marketing-step__number">{number}</span>
                <span className="marketing-step__icon"><Icon size={21} aria-hidden="true" /></span>
              </div>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="marketing-section marketing-discovery">
        <div className="marketing-section__heading">
          <p className="marketing-eyebrow">What HealthNav helps you explore</p>
          <h2>Healthcare information, made easier to navigate.</h2>
          <p>HealthNav brings discovery and comparison together without making the decision for you.</p>
        </div>
        <div className="marketing-discovery__grid">
          {discoveryOptions.map(({ title, description, icon: Icon }) => (
            <article className="marketing-discovery__card" key={title}>
              <span className="marketing-discovery__icon"><Icon size={23} aria-hidden="true" /></span>
              <span className="marketing-discovery__copy">
                <strong>{title}</strong>
                <small>{description}</small>
              </span>
            </article>
          ))}
        </div>
      </section>

      <section className="marketing-benefits" id="why-healthnav">
        <div className="marketing-benefits__inner">
          <div className="marketing-benefits__intro">
            <p className="marketing-eyebrow">Why choose HealthNav</p>
            <h2>Make healthcare discovery feel more manageable.</h2>
            <p>
              Healthcare choices can involve many details. HealthNav brings discovery
              and comparison tools together, so you can explore the information available
              and focus on what matters to you.
            </p>
            <Link to="/explore" className="marketing-benefits__link">
              Explore the public portal <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <div className="marketing-benefits__list">
            <article>
              <span>01</span>
              <div><h3>Information in one place</h3><p>Browse hospital, doctor and department information through connected directories.</p></div>
            </article>
            <article>
              <span>02</span>
              <div><h3>Compare what is available</h3><p>Review listed services and pricing details to support your own research.</p></div>
            </article>
            <article>
              <span>03</span>
              <div><h3>Explore on your terms</h3><p>Use search and discovery tools to find options relevant to your needs.</p></div>
            </article>
          </div>
        </div>
      </section>

      <section className="marketing-cta">
        <div className="marketing-cta__inner">
          <p className="marketing-eyebrow">Begin your search</p>
          <h2>A more informed next step starts with exploring.</h2>
          <p>Create an account to get started with HealthNav.</p>
          <Link to="/register" className="ui-btn marketing-cta__button ui-btn--lg">
            Get Started <ArrowRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}
