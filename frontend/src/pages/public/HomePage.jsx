import WhyHealthNav from '../../components/public/WhyHealthNav';
import HowItWorks from '../../components/public/HowItWorks';
import HomeCTA from '../../components/public/HomeCTA';
import HeroSection from '../../components/public/HeroSection';
import PopularDepartments from '../../components/public/PopularDepartments';
import FeaturedHospitals from '../../components/public/FeaturedHospitals';

export default function HomePage() {
  return (
    <div className="homepage">
      <HeroSection />
      <PopularDepartments />
      <FeaturedHospitals />
      <WhyHealthNav />
      <HowItWorks />
      <HomeCTA />
    </div>
  );
}
