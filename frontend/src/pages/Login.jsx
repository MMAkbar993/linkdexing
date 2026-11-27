import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { toast } from "react-toastify";
import { publicApi } from "../api";
import { authUrl } from "../api/endpoints";
import AuthCard, { AuthSubmit } from "../components/site/AuthCard";
import { pricing } from "../content/site";
import useCaptcha from "../hooks/useCaptcha";
import { errorMessage } from "../utils/errorMessage";
import { EMAIL_PATTERN } from "../utils/validation";

export default function LoginPage({ setRefresh }) {
  const getCaptchaToken = useCaptcha();
  const [loading, setLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm();

  const onSubmit = async (values) => {
    setLoading(true);
    try {
      const captchaToken = await getCaptchaToken("login");
      const res = await publicApi.post(`${authUrl}/login`, {
        ...values,
        captchaToken,
      });
      localStorage.setItem("jxidwrtdy", res.data.token);
      setRefresh(true);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthCard
      eyebrow="Log in"
      title="Welcome back."
      lede="Log in to submit links and check on your archive."
      foot={
        <>
          New to Linkdexing? <Link to="/register">Create an account</Link> and
          get {pricing.freeCredits} free credits.
        </>
      }
    >
      <form className="auth-form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="field">
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            type="email"
            className="form-control"
            autoComplete="email"
            disabled={loading}
            {...register("email", { required: true, pattern: EMAIL_PATTERN })}
          />
          {errors?.email && (
            <span className="error">Enter a valid email address.</span>
          )}
        </div>

        <div className="field">
          <div className="label-row">
            <label htmlFor="password">Password</label>
            <Link to="/forgot-password">Forgot password?</Link>
          </div>
          <input
            id="password"
            type="password"
            className="form-control"
            autoComplete="current-password"
            disabled={loading}
            {...register("password", { required: true })}
          />
          {errors?.password && (
            <span className="error">Enter your password.</span>
          )}
        </div>

        <AuthSubmit loading={loading} busy="Logging in…">
          Log in
        </AuthSubmit>
      </form>
    </AuthCard>
  );
}
