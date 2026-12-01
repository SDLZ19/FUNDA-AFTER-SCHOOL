import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  BookOpen, GraduationCap, Users, CheckCircle, ArrowRight,
  ClipboardList, CreditCard, Award, Phone, Mail, MapPin, ShieldCheck, Sparkles,
  Compass, PartyPopper,
} from 'lucide-react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const benefits = [
  { icon: GraduationCap, title: 'Expert Tutors', desc: 'Qualified tutors with proven experience and good learner interaction.' },
  { icon: Users,         title: 'Peer Learning', desc: 'We encourage peer-to-peer learning for all our students.' },
  { icon: CheckCircle,   title: 'Proven Results', desc: 'Our learners consistently achieve improved results in their chosen subjects.' },
  { icon: Compass,       title: 'Extra Curriculum activities', desc: 'Assistance with college and varsity applications, plus career guidance.' },
  { icon: PartyPopper,   title: 'Fun and Activities', desc: 'Hiking, braai sessions, motivational speakers and gaming activities.' },
];

const steps = [
  { icon: ClipboardList, label: 'Register',      desc: 'Create an account and register your learner for a programme.' },
  { icon: CreditCard,    label: 'Pay',            desc: 'Review the fee and transfer to Funda bank account.' },
  { icon: BookOpen,      label: 'Upload Proof',   desc: 'Log in and upload your proof of payment for verification.' },
  { icon: Award,         label: 'Start Learning', desc: 'Once confirmed, receive your programme details and start!' },
];

export default function HomePage() {
  const pageRef = useRef<HTMLDivElement>(null);
  const { hash } = useLocation();

  useEffect(() => {
    if (hash !== '#about') return;
    document.getElementById('about')?.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }, [hash]);

  useEffect(() => {
    const context = gsap.context(() => {
      const motion = gsap.matchMedia();
      motion.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('.hero-motion', {
          autoAlpha: 0,
          y: 28,
          duration: 0.8,
          stagger: 0.12,
          ease: 'power3.out',
          delay: 0.15,
        });

        gsap.utils.toArray<HTMLElement>('.scroll-reveal').forEach((element) => {
          gsap.fromTo(element, {
            autoAlpha: 0,
            y: 28,
          }, {
            autoAlpha: 1,
            y: 0,
            duration: 0.7,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: element,
              start: 'top 88%',
              once: true,
            },
          });
        });
      });

      return () => motion.revert();
    }, pageRef);

    return () => context.revert();
  }, []);

  return (
    <div ref={pageRef}>
      {/* ── Hero ────────────────────────────────────────────────────────── */}
      <section
        className="relative isolate overflow-hidden text-white"
        style={{
          backgroundImage:
            'linear-gradient(90deg, rgba(7,28,43,.96) 0%, rgba(18,52,81,.82) 48%, rgba(18,52,81,.40) 100%), url("/assets/funda-hero.png")',
          backgroundPosition: 'center 28%',
          backgroundRepeat: 'no-repeat',
          backgroundSize: 'cover',
        }}
      >
        <div className="absolute right-0 -top-32 h-96 w-72 rounded-full bg-cyan-300/10 blur-3xl sm:w-96" />
        <div className="absolute bottom-0 left-0 h-96 w-72 rounded-full bg-blue-400/10 blur-3xl sm:w-96" />
        <div className="relative mx-auto grid max-w-7xl items-start gap-10 px-4 py-10 sm:px-6 md:py-14 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14 lg:px-8">
          <div className="max-w-2xl">
            <span className="hero-motion mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.16em] text-blue-50 shadow-lg shadow-black/10 backdrop-blur">
              <Sparkles className="h-4 w-4 text-amber-300" />
              Enrolment open
            </span>
            <h1 className="hero-motion mb-6 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl md:text-6xl" style={{ fontFamily: 'Poppins, sans-serif' }}>
              Unlock your
              <span className="block text-cyan-200">academic potential.</span>
            </h1>
            <p className="hero-motion mb-9 max-w-xl text-lg leading-relaxed text-blue-100 sm:text-xl">
              Helping learners grow through focused subject support, structured study and a safe place to thrive.
            </p>
            <div className="hero-motion flex flex-wrap gap-3">
              <Link to="/register" className="group inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 font-semibold text-[#0f2942] shadow-lg shadow-black/15 transition duration-200 hover:-translate-y-0.5 hover:bg-cyan-50 hover:shadow-xl focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-[#123451]">
                Register now <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </Link>
              <Link to="/programmes" className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-6 py-3.5 font-semibold text-white backdrop-blur transition duration-200 hover:-translate-y-0.5 hover:bg-white/10 focus:outline-none focus:ring-2 focus:ring-white">
                Explore programmes
              </Link>
            </div>
            <div className="hero-motion mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-blue-100/90">
              <span className="inline-flex items-center gap-2"><CheckCircle className="h-4 w-4 text-emerald-300" /> Dedicated learner support</span>
              <span className="inline-flex items-center gap-2"><CheckCircle className="h-4 w-4 text-emerald-300" /> Grades 8–12</span>
            </div>
          </div>
          <div className="relative mx-auto w-full max-w-lg">
            <div className="absolute inset-8 rounded-[2rem] bg-cyan-300/20 blur-3xl" />
            <div className="relative overflow-hidden rounded-[2rem] border border-white/15 bg-white/[0.08] p-5 shadow-2xl shadow-black/25 backdrop-blur-md sm:p-7">
              <div className="mb-7 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-blue-100">Your next chapter</p>
                  <p className="mt-1 text-xl font-bold text-white" style={{ fontFamily: 'Poppins, sans-serif' }}>Starts with Funda</p>
                </div>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-200/15 text-cyan-200">
                  <GraduationCap className="h-6 w-6" />
                </div>
              </div>
              <div className="space-y-3">
                <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-[#09263b]/70 p-4 transition duration-200 hover:translate-x-1 hover:bg-[#09263b]">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-400/15 text-blue-200"><BookOpen className="h-5 w-5" /></div>
                  <div><p className="font-semibold text-white">To know about Funda:</p><p className="mt-0.5 text-sm text-blue-100/75">The history of funda and about Funda</p></div>
                  <ArrowRight className="ml-auto h-4 w-4 text-blue-200" />
                </div>
                <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-[#09263b]/70 p-4 transition duration-200 hover:translate-x-1 hover:bg-[#09263b]">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-400/15 text-emerald-200"><Users className="h-5 w-5" /></div>
                  <div><p className="font-semibold text-white">Support that fits</p><p className="mt-0.5 text-sm text-blue-100/75">Upgrading, after-school & boarding</p></div>
                  <ArrowRight className="ml-auto h-4 w-4 text-blue-200" />
                </div>
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-5 text-sm">
                <span className="text-blue-100/75">Small steps. Strong futures.</span>
                <span className="rounded-full bg-amber-300/15 px-3 py-1 font-semibold text-amber-200">Learn with confidence</span>
              </div>
            </div>
            <div className="relative mt-4 ml-auto hidden w-fit max-w-full items-center gap-3 rounded-2xl border border-white/20 bg-white p-3 pr-5 text-[#0f2942] shadow-xl sm:flex">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"><ShieldCheck className="h-5 w-5" /></div>
              <div><p className="text-sm font-bold">Safe & supported</p><p className="text-xs text-gray-500">A place to focus and grow</p></div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Programmes overview ──────────────────────────────────────────── */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="scroll-reveal mb-12 text-center">
            <h2 className="text-3xl font-bold text-gray-900 mb-3" style={{ fontFamily: 'Poppins, sans-serif' }}>Our Programmes</h2>
            <p className="text-gray-500 max-w-xl mx-auto">
              Three focused pathways designed around the unique needs of each learner.
            </p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Subject Upgrading */}
            <div className="scroll-reveal rounded-2xl border border-blue-100 bg-blue-50 p-8 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl">
              <div className="w-12 h-12 rounded-xl bg-[#0f2942] flex items-center justify-center mb-5">
                <GraduationCap className="w-6 h-6 text-white" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2" style={{ fontFamily: 'Poppins, sans-serif' }}>
                Subject Upgrading Programme
              </h3>
              <p className="text-gray-600 mb-5">
                Targeted support for learners who want to improve their results in one or more
                specific subjects. Ideal for learners who need an extra push to reach their target marks.
              </p>
              <ul className="space-y-2 mb-6">
                {['Focused subject tuition', 'Past exam paper practice', 'Personalised feedback', 'Grade 10 – 12'].map((f) => (
                  <li key={f} className="flex items-center gap-2 text-sm text-gray-700">
                    <CheckCircle className="w-4 h-4 text-[#0f2942] flex-shrink-0" /> {f}
                  </li>
                ))}
              </ul>
              <Link to="/register" className="btn-primary">
                Enrol now <ArrowRight className="w-4 h-4 ml-1" />
              </Link>
            </div>

            {/* After-School */}
            <div className="scroll-reveal rounded-2xl border border-green-100 bg-green-50 p-8 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl">
              <div className="w-12 h-12 rounded-xl bg-green-600 flex items-center justify-center mb-5">
                <BookOpen className="w-6 h-6 text-white" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2" style={{ fontFamily: 'Poppins, sans-serif' }}>
                After-School Programme
              </h3>
              <p className="text-gray-600 mb-5">
                Ongoing academic support after normal school hours for learners who benefit from
                structured study time and guided assistance across multiple learning areas.
              </p>
              <ul className="space-y-2 mb-6">
                {['Daily study sessions', 'Homework assistance', 'Multi-subject support', 'Grade 10 – 12'].map((f) => (
                  <li key={f} className="flex items-center gap-2 text-sm text-gray-700">
                    <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0" /> {f}
                  </li>
                ))}
              </ul>
              <Link to="/register" className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-green-700 text-white font-medium text-sm hover:bg-green-800 transition-colors">
                Enrol now <ArrowRight className="w-4 h-4 ml-1" />
              </Link>
            </div>

            {/* Boarding */}
            <div className="scroll-reveal rounded-2xl border border-amber-100 bg-amber-50 p-8 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl md:col-span-2 lg:col-span-1">
              <div className="w-12 h-12 rounded-xl bg-amber-600 flex items-center justify-center mb-5">
                <ShieldCheck className="w-6 h-6 text-white" />
              </div>
              <h3 className="text-xl font-bold text-gray-900 mb-2" style={{ fontFamily: 'Poppins, sans-serif' }}>
                Boarding Programme
              </h3>
              <p className="text-gray-600 mb-5">
                Safe and secure boarding facilities with 24/7 CCTV coverage and on-site security.
              </p>
              <ul className="space-y-2 mb-6">
                {[
                  'Safe and secure boarding facilities',
                  '24/7 CCTV coverage',
                  'On-site security guard',
                  'Breakfast, lunch and supper',
                  'Grade 8 – 12',
                ].map((f) => (
                  <li key={f} className="flex items-center gap-2 text-sm text-gray-700">
                    <CheckCircle className="w-4 h-4 text-amber-600 flex-shrink-0" /> {f}
                  </li>
                ))}
              </ul>
              <Link to="/register" className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-amber-700 text-white font-medium text-sm hover:bg-amber-800 transition-colors">
                Enrol now <ArrowRight className="w-4 h-4 ml-1" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ── About ──────────────────────────────────────────────────────── */}
      <section id="about" className="scroll-mt-24 overflow-hidden bg-[#0f2942] py-20 text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-[0.85fr_1.15fr] lg:px-8">
          <div className="scroll-reveal">
            <span className="mb-4 inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-cyan-200">
              <Sparkles className="h-4 w-4" /> About Funda
            </span>
            <h2 className="mb-5 text-3xl font-bold leading-tight sm:text-4xl" style={{ fontFamily: 'Poppins, sans-serif' }}>
              Helping every learner move forward.
            </h2>
            <p className="max-w-xl leading-relaxed text-blue-100/80">
              Funda brings together academic guidance and practical learner support. From focused subject upgrading to after-school study and boarding, our programmes are designed to help learners build confidence and reach their goals.
            </p>
            <Link to="/programmes" className="group mt-7 inline-flex items-center gap-2 font-semibold text-cyan-200 transition-colors hover:text-white">
              Find the right programme <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>
          <div className="scroll-reveal grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-white/[0.07] p-6 transition duration-300 hover:-translate-y-1 hover:bg-white/10">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-300/15 text-cyan-200"><GraduationCap className="h-5 w-5" /></div>
              <h3 className="mb-2 font-semibold text-white">Learning with purpose</h3>
              <p className="text-sm leading-relaxed text-blue-100/70">Focused tuition and structured study help learners make meaningful progress.</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.07] p-6 transition duration-300 hover:-translate-y-1 hover:bg-white/10 sm:translate-y-8">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-300/15 text-emerald-200"><Users className="h-5 w-5" /></div>
              <h3 className="mb-2 font-semibold text-white">Support for each journey</h3>
              <p className="text-sm leading-relaxed text-blue-100/70">Choose a pathway that matches each learner’s academic needs and circumstances.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Benefits ────────────────────────────────────────────────────── */}
      <section className="py-20 bg-gray-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="scroll-reveal mb-12 text-center">
            <h2 className="text-3xl font-bold text-gray-900 mb-3" style={{ fontFamily: 'Poppins, sans-serif' }}>Why choose Funda?</h2>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {benefits.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="scroll-reveal rounded-xl border border-gray-200 bg-white p-6 text-center shadow-sm transition duration-300 hover:-translate-y-1 hover:border-blue-200 hover:shadow-lg">
                <div className="w-12 h-12 rounded-full bg-blue-50 flex items-center justify-center mx-auto mb-4">
                  <Icon className="w-6 h-6 text-[#0f2942]" />
                </div>
                <h4 className="font-semibold text-gray-900 mb-2">{title}</h4>
                <p className="text-sm text-gray-500">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── How it works ────────────────────────────────────────────────── */}
      <section className="py-20 bg-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="scroll-reveal mb-12 text-center">
            <h2 className="text-3xl font-bold text-gray-900 mb-3" style={{ fontFamily: 'Poppins, sans-serif' }}>How it works</h2>
            <p className="text-gray-500">Four simple steps to get started.</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {steps.map(({ icon: Icon, label, desc }, i) => (
              <div key={label} className="scroll-reveal relative text-center">
                <div className="w-12 h-12 rounded-full bg-[#0f2942] text-white flex items-center justify-center mx-auto mb-3 text-lg font-bold">
                  {i + 1}
                </div>
                <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center mx-auto mb-3">
                  <Icon className="w-5 h-5 text-[#0f2942]" />
                </div>
                <h4 className="font-semibold text-gray-900 mb-1">{label}</h4>
                <p className="text-sm text-gray-500">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── CTA ────────────────────────────────────────────────────────── */}
      <section className="bg-gradient-to-r from-indigo-700 via-indigo-700 to-blue-700 py-16 text-white">
        <div className="scroll-reveal mx-auto max-w-3xl px-4 text-center">
          <h2 className="text-3xl font-bold mb-4" style={{ fontFamily: 'Poppins, sans-serif' }}>Ready to improve your results?</h2>
          <p className="text-indigo-200 mb-8">Registration is quick and straightforward. Get started today.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link to="/register" className="bg-white text-[#0f2942] font-semibold px-8 py-3 rounded-lg hover:bg-indigo-50 transition-colors">
              Register now
            </Link>
            <Link to="/login" className="bg-[#0f2942] border border-indigo-400 text-white font-semibold px-8 py-3 rounded-lg hover:bg-indigo-500 transition-colors">
              Log in
            </Link>
          </div>
        </div>
      </section>

      {/* ── Contact ────────────────────────────────────────────────────── */}
      <section className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <h2 className="text-2xl font-bold text-gray-900 mb-2" style={{ fontFamily: 'Poppins, sans-serif' }}>Contact us</h2>
            <p className="text-gray-500">Have a question? We'd love to hear from you.</p>
          </div>
          <div className="flex flex-wrap justify-center gap-8 text-sm text-gray-600">
            <div className="flex items-center gap-2 text-[#0f2942]">
              <Phone className="w-5 h-5 text-indigo-500" />
              <span>081 430 4487</span>
            </div>
            <div className="flex items-center gap-2 text-[#0f2942]">
              <Mail className="w-5 h-5 text-indigo-500" />
              <span>funda@fundaprogram.co.za</span>
            </div>
            <div className="flex items-center gap-2 text-[#0f2942]">
              <MapPin className="w-5 h-5 text-indigo-500" />
              <span>Pietermaritzburg, South Africa</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
