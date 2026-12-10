import { Hero } from "./components/landing/Hero";
import { Benefits, Faq, FinalCta, HowItWorks, PrivacyFacts, ReceiveLink, Tagline, UseCases } from "./components/landing/Sections";

/** F06 landing page. No location request here (AC-1): the zone screen asks after "Start sharing". */
const App = () => (
  <>
    <Hero />
    <Benefits />
    <Tagline />
    <HowItWorks />
    <UseCases />
    <ReceiveLink />
    <PrivacyFacts />
    <Faq />
    <FinalCta />
  </>
);

export default App;
