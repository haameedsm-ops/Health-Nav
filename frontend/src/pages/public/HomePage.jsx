import WhyHealthNav from '../../components/public/WhyHealthNav';
import HowItWorks from '../../components/public/HowItWorks';
import HomeCTA from '../../components/public/HomeCTA';
import HeroSection from '../../components/public/HeroSection';
import PopularDepartments from '../../components/public/PopularDepartments';
import FeaturedHospitals from '../../components/public/FeaturedHospitals';
import FeaturedDoctors from '../../components/public/FeaturedDoctors';
import useAuth from '../../auth/useAuth';

export default function HomePage() {
  const { user } = useAuth();
  const isPatient = user?.roles?.includes('patient');

  return (
    <div className="homepage">
      <HeroSection />
      <PopularDepartments />
      <FeaturedHospitals />
      <FeaturedDoctors />
      <WhyHealthNav />
      <HowItWorks />
      {!isPatient && <HomeCTA />}
    </div>
  );
}
