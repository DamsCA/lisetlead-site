import type { Metadata } from 'next';
import LegalPage from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Politique de confidentialité' };

export default function ConfidentialitePage() {
  return (
    <LegalPage title='Politique de confidentialité' updated='2 janvier 2027'>
      <h2>Qui est responsable de vos données ?</h2>
      <p>
        Lis et Lead est édité par Damien Aure, responsable du traitement de vos données. Pour toute
        question, ou pour exercer vos droits, écrivez à{' '}
        <a href='mailto:contact@lisetlead.com' className='underline'>
          contact@lisetlead.com
        </a>
        .
      </p>

      <h2>Ce que nous enregistrons</h2>
      <ul>
        <li>
          <strong>Votre compte</strong> : votre adresse e-mail et votre mot de passe. Le mot de
          passe est conservé chiffré par notre prestataire Supabase : personne ne peut le lire, pas
          même nous.
        </li>
        <li>
          <strong>Votre bibliothèque en ligne</strong> : les livres que vous y ajoutez, leurs
          couvertures, votre progression, vos surlignages et vos notes, vos réglages de lecture et
          des statistiques de lecture (pages lues, durée). Ils servent à vous retrouver sur tous vos
          appareils.
        </li>
        <li>
          <strong>Si vous vous connectez avec Google</strong> : nous recevons de Google votre nom,
          votre adresse e-mail et votre photo de profil, uniquement pour créer et reconnaître votre
          compte.
        </li>
        <li>
          <strong>Si vous vous connectez avec Apple</strong> : nous recevons d’Apple un identifiant
          et votre adresse e-mail, ou une adresse relais si vous choisissez de masquer la vôtre,
          uniquement pour créer et reconnaître votre compte.
        </li>
        <li>
          <strong>Si vous vous abonnez à Lis et Lead Plus</strong> : sur le site, le paiement passe
          par Stripe ; dans l’application, par l’App Store d’Apple ou par Google Play. Nous ne
          voyons jamais votre carte : nous recevons seulement la preuve de l’abonnement (la formule,
          son identifiant et sa date de fin) pour activer Plus sur votre compte.
        </li>
        <li>
          <strong>Si vous nous signalez un problème</strong> (« Signaler un problème ») : votre
          message, la capture d’écran si vous en joignez une, votre adresse e-mail (celle de votre
          compte, ou celle que vous indiquez) et des informations techniques : la page ouverte, la
          taille de l’écran, le type d’appareil et de navigateur, le pays de connexion, la langue et
          les dernières erreurs de la page. Elles servent seulement à trouver et corriger le
          problème, et à vous répondre.
        </li>
        <li>
          <strong>Si vous acceptez les notifications dans l’appli</strong> : une adresse technique
          de votre téléphone, donnée par Google ou Apple, pour vous envoyer les rappels et les
          nouvelles de Lis et Lead. Elle est effacée quand vous les coupez ou que vous vous
          déconnectez.
        </li>
        <li>
          <strong>La fréquentation</strong> : les pages ouvertes et quelques étapes, comme une
          séance terminée, avec le pays, le type d’appareil, le site d’où vous venez, et si vous
          êtes connecté ou non. Pour ne pas compter deux fois la même personne, nous calculons un
          code à partir de votre adresse IP et de votre navigateur. Il change chaque jour. Nous ne
          gardons pas votre adresse IP, et rien ne relie ce code à votre compte.
        </li>
        <li>
          <strong>Des journaux techniques</strong> : notre hébergeur enregistre l’adresse IP, le
          type de navigateur et les pages demandées, quelques jours, pour la sécurité et le bon
          fonctionnement du service.
        </li>
      </ul>

      <h2>Pourquoi</h2>
      <ul>
        <li>
          Faire fonctionner votre compte et votre bibliothèque sur tous vos appareils : c’est le
          service que vous nous demandez.
        </li>
        <li>Protéger le service contre les abus : c’est notre intérêt légitime.</li>
        <li>
          Savoir combien de personnes utilisent Lis et Lead, et à quel moment elles s’arrêtent, pour
          l’améliorer : c’est notre intérêt légitime.
        </li>
        <li>
          Corriger les problèmes que vous nous signalez et vous répondre : c’est le service que vous
          nous demandez en nous écrivant.
        </li>
        <li>
          Si vous avez coché la case prévue pour cela : vous envoyer par e-mail les nouveaux livres
          offerts, le classement du défi et nos offres. Vous pouvez retirer votre accord à tout
          moment, par le lien de désinscription présent dans chaque e-mail ou en nous écrivant.
        </li>
      </ul>
      <p>
        Nous ne vendons pas vos données. Il n’y a ni publicité, ni outil de statistiques ou de
        publicité qui vous suivrait.
      </p>

      <h2>Traduction et lecture à voix haute</h2>
      <p>
        La traduction IA passe par notre serveur : il envoie le passage au modèle de traduction de
        Cloudflare (Workers AI) et compte le nombre de paragraphes ou de caractères traduits sur
        votre compte, pour appliquer les limites de votre formule. Le texte et sa traduction ne sont
        pas conservés.
      </p>
      <p>
        Quand vous traduisez un passage sans la traduction IA, son texte est envoyé au service de
        traduction choisi dans les réglages : Google Traduction ou Microsoft Translator. Quand vous
        écoutez un livre avec une voix en ligne, le texte lu est envoyé au service de voix de
        Microsoft. Ces services reçoivent le texte et l’adresse IP de votre appareil, jamais votre
        compte, et appliquent leurs propres règles de confidentialité. Les voix premium passent par
        notre serveur, qui envoie le texte lu à Fish Audio et garde l’audio obtenu, sans aucun lien
        avec votre compte, pour ne pas le refaire la prochaine fois. Les voix intégrées à votre
        appareil fonctionnent sans rien envoyer.
      </p>

      <h2>Nos prestataires</h2>
      <ul>
        <li>Supabase : comptes et base de données, hébergés dans l’Union européenne (Paris).</li>
        <li>
          Cloudflare : hébergement de l’application, stockage des fichiers de livres (en Europe de
          l’Ouest) et traduction IA.
        </li>
        <li>
          Resend : envoi des e-mails du compte (confirmation, mot de passe oublié) et, si vous
          l’avez accepté, des nouvelles de Lis et Lead.
        </li>
        <li>Stripe : paiement de l’abonnement sur le site.</li>
        <li>
          Apple et Google : paiement de l’abonnement dans l’application, selon leurs propres règles.
        </li>
      </ul>
      <p>
        Ils agissent pour notre compte. S’ils traitent certaines données hors de l’Union européenne,
        ils s’y engagent par les clauses contractuelles types de la Commission européenne.
      </p>

      <h2>Combien de temps</h2>
      <p>
        Vos données sont conservées tant que votre compte existe. Quand vous supprimez votre compte
        (sur le site : Compte, puis « Supprimer le compte » ; dans l’application : Mon compte, puis
        « Supprimer mon compte »), votre compte, votre bibliothèque en ligne et vos fichiers sont
        effacés aussitôt de nos systèmes. Des copies de sauvegarde techniques peuvent subsister
        quelques jours chez nos prestataires avant d’être écrasées. Les journaux techniques
        s’effacent d’eux-mêmes après quelques jours. Les messages envoyés par « Signaler un problème
        » sont effacés au plus tard 12 mois après leur envoi.
      </p>

      <h2>Vos droits</h2>
      <p>
        Vous pouvez accéder à vos données, les corriger, les effacer, les récupérer ou vous opposer
        à un traitement. La suppression se fait directement dans l’application. Pour le reste,
        écrivez à contact@lisetlead.com. Vous pouvez aussi adresser une réclamation à la CNIL
        (www.cnil.fr).
      </p>

      <h2>Ce qui reste sur votre appareil</h2>
      <p>
        Lis et Lead enregistre sur votre appareil ce dont il a besoin pour fonctionner : votre
        session de connexion, vos réglages et les livres que vous lisez. Rien de tout cela ne sert à
        vous suivre ni à vous montrer de la publicité.
      </p>

      <h2>Modifications</h2>
      <p>Cette politique peut évoluer. La date en haut de la page indique la dernière version.</p>
    </LegalPage>
  );
}
