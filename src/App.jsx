import { lazy, Suspense, useEffect } from "react";
import { Navigate, Routes, Route, useLocation } from "react-router-dom";
import ProtectedRoute from "./auth/ProtectedRoute";
import SubscriptionRoute from "./auth/SubscriptionRoute";
import ProfessionalRoute from "./auth/ProfessionalRoute";
import ResumeSession from "./auth/ResumeSession";
import AdminRoute from "./auth/AdminRoute";
import LegalRoute from "./auth/LegalRoute";
import InviteAccessRoute from "./auth/InviteAccessRoute";
import PasswordRecoveryRoute, { InvalidRecoveryLink } from "./auth/PasswordRecoveryRoute";
import { isExpiredRecoveryUrlError } from "./auth/recoveryUrlError";
import LoadingFallback from "./components/LoadingFallback";
import MobileBottomNavigation from "./components/MobileBottomNavigation";
import PwaExperienceManager from "./features/pwa/PwaExperienceManager";
import { isStandaloneMode } from "./features/pwa/utils/pwaInstallState";
import StudentExperienceErrorBoundary from "./features/studentExperienceV2/guards/StudentExperienceErrorBoundary.jsx";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const Agenda = lazy(() => import("./pages/Agenda"));
const Alunos = lazy(() => import("./pages/Alunos"));
const Financeiro = lazy(() => import("./pages/Financeiro"));
const GestaoInteligente = lazy(() => import("./pages/GestaoInteligente"));
const Treinos = lazy(() => import("./pages/Treinos"));
const Exercicios = lazy(() => import("./pages/Exercicios"));
const Avaliacoes = lazy(() => import("./pages/Avaliacoes"));
const Planos = lazy(() => import("./pages/Planos"));
const AdminUsuarios = lazy(() => import("./pages/AdminUsuarios"));
const AdminLogs = lazy(() => import("./pages/AdminLogs"));
const AlterarSenha = lazy(() => import("./pages/AlterarSenha"));
const LandingPage = lazy(() => import("./pages/LandingPage"));
const Sobre = lazy(() => import("./pages/Sobre"));
const Login = lazy(() => import("./auth/Login"));
const AssinaturaPendente = lazy(() => import("./pages/AssinaturaPendente"));
const CriarSenha = lazy(() => import("./pages/CriarSenha"));
const RedefinirSenha = lazy(() => import("./pages/RedefinirSenha"));
const AceiteLegal = lazy(() => import("./pages/AceiteLegal"));
const PoliticaPrivacidade = lazy(() => import("./pages/PoliticaPrivacidade"));
const TermosUso = lazy(() => import("./pages/TermosUso"));
const NotFound = lazy(() => import("./pages/NotFound"));
const MinhaArea = lazy(() => import("./pages/MinhaArea"));
const StudentShell = lazy(() => import("./features/studentExperienceV2/layout/StudentShell"));
const StudentHomeV2 = lazy(() => import("./features/studentExperienceV2/home/StudentHomeV2"));
const StudentTrainingLibraryV2 = lazy(() => import("./features/studentExperienceV2/training/StudentTrainingLibraryV2"));
const StudentEvolutionV2 = lazy(() => import("./features/studentExperienceV2/evolution/StudentEvolutionV2"));
const StudentProfileV2 = lazy(() => import("./features/studentExperienceV2/profile/StudentProfileV2"));
const ProfessionalContactSettings = lazy(() => import("./features/contactSettings/ProfessionalContactSettings"));
const StudentWorkoutPlayerV2 = lazy(() => import("./features/studentExperienceV2/player/StudentWorkoutPlayerV2"));
const StudentWorkoutFallback = lazy(() => import("./features/studentExperienceV2/routes/StudentWorkoutFallback"));
const StudentExperienceV2Route = lazy(() => import("./features/studentExperienceV2/guards/StudentExperienceV2Route"));
const StudentEntryRoute = lazy(() => import("./features/studentExperienceV2/guards/StudentEntryRoute"));

function App() {
  return (
    <>
      <ScrollToTop />
      <Suspense fallback={<LoadingFallback texto="Carregando página..." variant="route" />}>
        <Routes>
          <Route
            path="/login"
            element={
              <ResumeSession>
                <Login />
              </ResumeSession>
            }
          />
          <Route path="/politica-privacidade" element={<PoliticaPrivacidade />} />
          <Route path="/termos-de-uso" element={<TermosUso />} />
          <Route
            path="/aceite-legal"
            element={
              <ProtectedRoute>
                <AceiteLegal />
              </ProtectedRoute>
            }
          />
          <Route
            path="/assinatura"
            element={
              <ProtectedRoute>
                <AssinaturaPendente />
              </ProtectedRoute>
            }
          />
          <Route
            path="/assinatura-pendente"
            element={
              <ProtectedRoute>
                <AssinaturaPendente />
              </ProtectedRoute>
            }
          />
          <Route
            path="/alterar-senha"
            element={
              <ProtectedRoute>
                <SubscriptionRoute>
                  <LegalRoute>
                    <AppMobileNav>
                      <AlterarSenha />
                    </AppMobileNav>
                  </LegalRoute>
                </SubscriptionRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/criar-senha"
            element={
              <InviteAccessRoute>
                <CriarSenha />
              </InviteAccessRoute>
            }
          />
          <Route
            path="/redefinir-senha"
            element={
              <PasswordRecoveryRoute>
                <RedefinirSenha />
              </PasswordRecoveryRoute>
            }
          />
          <Route path="/" element={<LandingPageOrRecoveryError />} />
          <Route path="/sobre" element={<Sobre />} />
          <Route
            path="/minha-area"
            element={
              <ProtectedRoute>
                <StudentEntryRoute>
                  <MinhaArea />
                </StudentEntryRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/minha-area"
            element={<ProtectedRoute><StudentExperienceErrorBoundary><StudentExperienceV2Route><StudentShell /></StudentExperienceV2Route></StudentExperienceErrorBoundary></ProtectedRoute>}
          >
            <Route path="inicio" element={<StudentHomeV2 />} />
            <Route path="treinos" element={<StudentTrainingLibraryV2 />} />
            <Route path="treinos/:workoutId" element={<StudentTrainingLibraryV2 />} />
            <Route path="evolucao" element={<StudentEvolutionV2 />} />
            <Route path="perfil" element={<StudentProfileV2 />} />
            <Route path="*" element={<Navigate to="inicio" replace />} />
          </Route>
          <Route
            path="/minha-area/treino/:sessionId"
            element={<ProtectedRoute><StudentExperienceErrorBoundary><StudentExperienceV2Route><StudentWorkoutPlayerV2 /></StudentExperienceV2Route></StudentExperienceErrorBoundary></ProtectedRoute>}
          />
          <Route
            path="/workout/:sessionId"
            element={<ProtectedRoute><StudentExperienceErrorBoundary><StudentExperienceV2Route><StudentWorkoutFallback /></StudentExperienceV2Route></StudentExperienceErrorBoundary></ProtectedRoute>}
          />
          <Route
            path="/contato-alunos"
            element={
              <ProtectedRoute>
                <SubscriptionRoute>
                  <LegalRoute>
                    <ProfessionalRoute>
                      <AppMobileNav>
                        <ProfessionalContactSettings />
                      </AppMobileNav>
                    </ProfessionalRoute>
                  </LegalRoute>
                </SubscriptionRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <SubscriptionRoute>
                  <LegalRoute>
                    <ProfessionalRoute>
                      <AppMobileNav>
                        <Dashboard />
                      </AppMobileNav>
                    </ProfessionalRoute>
                  </LegalRoute>
                </SubscriptionRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/agenda"
            element={
              <ProtectedRoute>
                <SubscriptionRoute>
                  <LegalRoute>
                    <ProfessionalRoute>
                      <AppMobileNav>
                        <Agenda />
                      </AppMobileNav>
                    </ProfessionalRoute>
                  </LegalRoute>
                </SubscriptionRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/alunos"
            element={
              <ProtectedRoute>
                <SubscriptionRoute>
                  <LegalRoute>
                    <ProfessionalRoute>
                      <AppMobileNav>
                        <Alunos />
                      </AppMobileNav>
                    </ProfessionalRoute>
                  </LegalRoute>
                </SubscriptionRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/financeiro"
            element={
              <ProtectedRoute>
                <SubscriptionRoute>
                  <LegalRoute>
                    <ProfessionalRoute>
                      <AppMobileNav>
                        <Financeiro />
                      </AppMobileNav>
                    </ProfessionalRoute>
                  </LegalRoute>
                </SubscriptionRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/planos"
            element={
              <ProtectedRoute>
                <SubscriptionRoute>
                  <LegalRoute>
                    <ProfessionalRoute>
                      <AppMobileNav>
                        <Planos />
                      </AppMobileNav>
                    </ProfessionalRoute>
                  </LegalRoute>
                </SubscriptionRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/gestao-inteligente"
            element={
              <ProtectedRoute>
                <SubscriptionRoute>
                  <LegalRoute>
                    <ProfessionalRoute>
                      <AppMobileNav>
                        <GestaoInteligente />
                      </AppMobileNav>
                    </ProfessionalRoute>
                  </LegalRoute>
                </SubscriptionRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/avaliacoes"
            element={
              <ProtectedRoute>
                <SubscriptionRoute>
                  <LegalRoute>
                    <ProfessionalRoute>
                      <AppMobileNav>
                        <Avaliacoes />
                      </AppMobileNav>
                    </ProfessionalRoute>
                  </LegalRoute>
                </SubscriptionRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/treinos"
            element={
              <ProtectedRoute>
                <SubscriptionRoute>
                  <LegalRoute>
                    <ProfessionalRoute>
                      <AppMobileNav>
                        <Treinos />
                      </AppMobileNav>
                    </ProfessionalRoute>
                  </LegalRoute>
                </SubscriptionRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/exercicios"
            element={
              <ProtectedRoute>
                <SubscriptionRoute>
                  <LegalRoute>
                    <ProfessionalRoute>
                      <AppMobileNav>
                        <Exercicios />
                      </AppMobileNav>
                    </ProfessionalRoute>
                  </LegalRoute>
                </SubscriptionRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/usuarios"
            element={
              <ProtectedRoute>
                <SubscriptionRoute>
                  <LegalRoute>
                    <AdminRoute>
                      <AppMobileNav>
                        <AdminUsuarios />
                      </AppMobileNav>
                    </AdminRoute>
                  </LegalRoute>
                </SubscriptionRoute>
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/logs"
            element={
              <ProtectedRoute>
                <SubscriptionRoute>
                  <LegalRoute>
                    <AdminRoute>
                      <AppMobileNav>
                        <AdminLogs />
                      </AppMobileNav>
                    </AdminRoute>
                  </LegalRoute>
                </SubscriptionRoute>
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </>
  );
}

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}

function LandingPageOrRecoveryError() {
  if (isExpiredRecoveryUrlError(window.location.hash)) return <InvalidRecoveryLink />;
  if (isStandaloneMode()) {
    return (
      <ResumeSession>
        <LandingPage />
      </ResumeSession>
    );
  }
  return <LandingPage />;
}

function AppMobileNav({ children }) {
  return (
    <PwaExperienceManager role="professional">
      {children}
      <MobileBottomNavigation />
    </PwaExperienceManager>
  );
}

export default App;
