import React from 'react';

export default function ErrorPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-slate-900 text-white">
      <h1 className="text-4xl font-bold mb-4">Une erreur est survenue</h1>
      <p className="text-lg mb-6">Veuillez réessayer ou contacter l'administrateur.</p>
      <a href="/admin" className="px-4 py-2 bg-blue-600 rounded hover:bg-blue-500 text-white font-semibold">Retour à l'administration</a>
    </div>
  );
}
