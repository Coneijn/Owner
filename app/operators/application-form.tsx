'use client';

import { useState } from 'react';
import { OPERATOR_CITIES, OPERATOR_EXPERIENCE, type Lang, type OperatorsCopy } from './copy';

const fieldClass =
  'mt-1 w-full rounded-xl bg-[#0a0f1c] border border-gray-700 px-4 py-3 text-white placeholder-gray-500 focus:border-[#f8ed1a] outline-none';

export default function OperatorApplicationForm({ lang, copy }: { lang: Lang; copy: OperatorsCopy['form'] }) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError('');

    const formData = new FormData(event.currentTarget);
    const utm: Record<string, string> = {};
    ['utm_campaign', 'utm_source', 'utm_medium', 'utm_content'].forEach((key) => {
      const value = sessionStorage.getItem(key);
      if (value) utm[key] = value;
    });

    try {
      const response = await fetch('/api/operators/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.get('name'),
          phone: formData.get('phone'),
          email: formData.get('email'),
          city: formData.get('city'),
          experience: formData.get('experience'),
          about: formData.get('about'),
          lang,
          utm,
        }),
      });

      if (!response.ok) {
        throw new Error(`Operator application failed: ${response.status}`);
      }
      setIsSuccess(true);
    } catch (err) {
      console.error(err);
      setError(copy.error);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSuccess) {
    return (
      <div className="rounded-[2rem] bg-[#121826] border border-[#f8ed1a]/50 p-8 md:p-10 text-center">
        <h3 className="text-2xl font-black uppercase tracking-tight text-[#f8ed1a]">{copy.successTitle}</h3>
        <p className="mt-3 text-gray-300">{copy.successBody}</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-[2rem] bg-[#121826] border border-gray-800 p-6 md:p-8 space-y-4">
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="block">
          <span className="text-sm font-bold">{copy.name}</span>
          <input name="name" required autoComplete="name" className={fieldClass} placeholder={copy.namePh} />
        </label>
        <label className="block">
          <span className="text-sm font-bold">{copy.phone}</span>
          <input name="phone" type="tel" required autoComplete="tel" className={fieldClass} placeholder={copy.phonePh} />
        </label>
      </div>
      <label className="block">
        <span className="text-sm font-bold">{copy.email}</span>
        <input name="email" type="email" required autoComplete="email" className={fieldClass} placeholder={copy.emailPh} />
      </label>
      <label className="block">
        <span className="text-sm font-bold">{copy.city}</span>
        <select name="city" required defaultValue="" className={`${fieldClass} text-gray-300`}>
          <option value="" disabled>{copy.cityPh}</option>
          {OPERATOR_CITIES.map((city) => (
            <option key={city.value} value={city.value}>{city[lang]}</option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="text-sm font-bold">{copy.experience}</span>
        <select name="experience" required defaultValue="" className={`${fieldClass} text-gray-300`}>
          <option value="" disabled>{copy.experiencePh}</option>
          {OPERATOR_EXPERIENCE.map((item) => (
            <option key={item.value} value={item.value}>{item[lang]}</option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="text-sm font-bold">
          {copy.about} <span className="text-gray-500 font-normal">{copy.optional}</span>
        </span>
        <textarea name="about" rows={3} className={fieldClass} placeholder={copy.aboutPh} />
      </label>
      {error && <p className="text-sm text-red-400">{error}</p>}
      <button
        type="submit"
        disabled={isSubmitting}
        className="w-full bg-[#f8ed1a] text-black font-black uppercase tracking-tight rounded-full py-4 text-lg hover:scale-[1.01] transition disabled:opacity-60 disabled:hover:scale-100"
      >
        {isSubmitting ? copy.submitting : copy.submit}
      </button>
      <p className="text-xs text-gray-500 text-center">{copy.consent}</p>
    </form>
  );
}
