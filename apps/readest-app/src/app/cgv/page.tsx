import type { Metadata } from 'next';
import LegalPage from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Conditions générales de vente' };

// The prices, quotas and renewal rules below are those of the app (Stripe
// prices of 22 Nov 2026, api/ai/translate and api/fishaudio/tts quotas, the
// Stripe customer portal that cancels at the end of the period). § 6: a book of
// the library bought on its own (api/stripe/livre, 30 Nov 2026). Plus bought in
// the store apps, and the book of the month: 23 Dec 2026.
export default function CgvPage() {
  return (
    <LegalPage title='Conditions générales de vente' updated='23 décembre 2026'>
      <p>
        Ces conditions s’appliquent à l’abonnement Lis et Lead Plus et à l’achat d’un livre de la
        bibliothèque Lis et Lead, vendus en ligne par l’éditeur de Lis et Lead (voir les{' '}
        <a href='/mentions-legales'>mentions légales</a>). En vous abonnant ou en achetant un livre,
        vous les acceptez.
      </p>

      <h2>1. Ce que vous achetez</h2>
      <p>Lis et Lead est gratuit. L’abonnement Plus ajoute, tant qu’il est actif :</p>
      <ul>
        <li>la traduction IA naturelle ;</li>
        <li>les voix premium ;</li>
        <li>tous les livres de la bibliothèque Lis et Lead ;</li>
        <li>dans l’application pour téléphone, les séances du livre du mois ;</li>
        <li>5 Go de stockage en ligne pour votre bibliothèque.</li>
      </ul>
      <p>
        Ces services sont destinés à la lecture personnelle. Pour garantir leur qualité à tous les
        abonnés, un usage raisonnable s’applique : jusqu’à 100 000 caractères traduits par jour et 2
        heures d’écoute en voix premium par mois, ou 50 000 caractères et 1 heure aux prix Afrique.
        Les séances du livre du mois n’y sont pas comptées. Au-delà, la lecture continue avec la
        traduction standard et les voix standard, jusqu’au lendemain pour la traduction et jusqu’au
        mois suivant pour les voix.
      </p>

      <h2>2. Prix</h2>
      <ul>
        <li>Plus au mois : 6,99 € par mois ;</li>
        <li>Plus à l’année : 59,99 € par an.</li>
      </ul>
      <p>
        En Afrique : 1 990 F CFA par mois ou 16 900 F CFA par an dans les pays du franc CFA, et 2,99
        € par mois ou 25,99 € par an dans les autres pays d’Afrique. Le prix appliqué est celui du
        pays depuis lequel vous vous abonnez.
      </p>
      <p>
        Dans l’application pour téléphone, le prix est celui que l’App Store ou Google Play affiche
        dans votre pays.
      </p>
      <p>
        Les prix sont indiqués en euros, toutes taxes comprises. Le prix affiché au moment de votre
        commande est celui que vous payez pour toute la période choisie. Si le prix change, vous en
        êtes prévenu par e-mail au moins 30 jours avant le renouvellement suivant, et vous pouvez
        résilier avant.
      </p>

      <h2>3. Commande et paiement</h2>
      <p>
        Vous vous abonnez depuis la page Compte de l’application. Le paiement est traité par notre
        prestataire Stripe : nous ne voyons jamais vos coordonnées bancaires. Le premier paiement a
        lieu à la commande, puis au début de chaque nouvelle période. Plus est activé dès le
        paiement accepté.
      </p>
      <p>
        Essai gratuit : pour un premier abonnement sur le site, les 7 premiers jours sont offerts.
        Plus est activé tout de suite, votre carte est enregistrée à la commande et le premier
        paiement a lieu à la fin des 7 jours, sauf si vous résiliez avant depuis la page Compte. Un
        seul essai par personne.
      </p>
      <p>
        Dans l’application pour téléphone, vous vous abonnez par l’App Store ou Google Play, et vous
        payez avec votre compte Apple ou Google. Si un essai gratuit vous est proposé, sa durée, la
        date du premier paiement et le prix sont affichés avant la commande. L’abonnement commence à
        la fin de l’essai, sauf si vous l’avez arrêté avant. Sur iPhone, arrêtez-le au moins 24
        heures avant la fin.
      </p>

      <h2>4. Durée, renouvellement et résiliation</h2>
      <p>
        L’abonnement est sans engagement. Il se renouvelle automatiquement chaque mois ou chaque
        année, selon votre choix, jusqu’à ce que vous le résiliiez.
      </p>
      <p>
        Vous pouvez résilier à tout moment depuis la page Compte, bouton « Gérer l’abonnement », en
        quelques clics. La résiliation prend effet à la fin de la période déjà payée : vous gardez
        Plus jusque-là, et aucun nouveau paiement n’est prélevé. La période en cours n’est pas
        remboursée au prorata, sauf dans le cas du droit de rétractation ci-dessous.
      </p>
      <p>
        Un abonnement pris dans l’application s’arrête dans les réglages de votre compte Apple ou
        Google, à la page des abonnements. Supprimer l’application ne l’arrête pas.
      </p>

      <h2>5. Droit de rétractation</h2>
      <p>
        Vous disposez de 14 jours à compter de votre premier abonnement pour vous rétracter, sans
        avoir à donner de raison. En vous abonnant, vous demandez à profiter de Plus tout de suite :
        si vous vous rétractez dans ces 14 jours, nous vous remboursons tout de même la totalité du
        premier paiement.
      </p>
      <p>
        Pour vous rétracter, écrivez à{' '}
        <a href='mailto:contact@lisetlead.com'>contact@lisetlead.com</a> depuis l’adresse de votre
        compte, par exemple : « Je me rétracte de mon abonnement Lis et Lead Plus souscrit le
        [date]. » Le remboursement est fait sous 14 jours, sur le moyen de paiement utilisé.
      </p>
      <p>
        Pour un abonnement pris dans l’application, le remboursement se demande à Apple ou à Google,
        qui a reçu le paiement. Écrivez-nous si vous avez besoin d’aide.
      </p>

      <h2>6. Achat d’un livre à l’unité</h2>
      <p>
        Sur le site, vous pouvez aussi acheter un seul livre de la bibliothèque Lis et Lead, sans
        abonnement. Son prix est affiché avant le paiement, toutes taxes comprises, et vous le payez
        une seule fois, par l’intermédiaire de Stripe. Le livre s’ajoute aussitôt à votre
        bibliothèque Lis et Lead et y reste, tant que votre compte existe : vous le lisez dans la
        liseuse, qui peut aussi vous le lire à voix haute avec les voix standard. Les voix premium
        et la traduction IA restent incluses dans Plus.
      </p>
      <p>
        Le livre est un contenu numérique fourni tout de suite : en payant, vous demandez à le
        recevoir immédiatement et vous renoncez à votre droit de rétractation pour ce livre. S’il ne
        s’ouvre pas, écrivez à <a href='mailto:contact@lisetlead.com'>contact@lisetlead.com</a> :
        nous réglons le problème ou nous vous remboursons.
      </p>

      <h2>7. Disponibilité du service</h2>
      <p>
        Nous faisons de notre mieux pour que Lis et Lead soit disponible à tout moment, mais des
        interruptions peuvent arriver (maintenance, panne d’un prestataire). Si une voix premium ou
        la traduction IA est momentanément indisponible, la lecture continue avec la version
        standard. Une interruption longue de votre fait ou du nôtre peut donner lieu à un geste
        commercial : écrivez-nous.
      </p>

      <h2>8. Vos livres</h2>
      <p>
        Vous n’importez que des livres que vous avez le droit de lire. Les traductions et les voix
        sont produites automatiquement, pour votre lecture personnelle : elles peuvent contenir des
        erreurs et ne doivent pas être redistribuées. Le reste de l’usage de l’application est
        décrit dans les <a href='/cgu'>conditions générales d’utilisation</a>.
      </p>

      <h2>9. Données personnelles</h2>
      <p>
        Voir la <a href='/confidentialite'>politique de confidentialité</a>.
      </p>

      <h2>10. Réclamations et droit applicable</h2>
      <p>
        Pour toute question ou réclamation, écrivez à{' '}
        <a href='mailto:contact@lisetlead.com'>contact@lisetlead.com</a> : nous répondons sous 7
        jours. Ces conditions sont soumises au droit français. Si vous êtes consommateur, vous
        gardez la protection des règles impératives du pays où vous résidez.
      </p>
    </LegalPage>
  );
}
