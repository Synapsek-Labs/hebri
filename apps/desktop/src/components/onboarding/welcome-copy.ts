import type { Locale } from '@/i18n'

interface WelcomeCopy {
  title: string
  description: string
  own: string
  ownHint: string
  synapsek: string
  back: string
  later: string
  laterHint: string
  browser: string
  connect: string
  start: string
}

export const welcomeCopy: Record<Locale, WelcomeCopy> = {
  en: {
    title: 'Welcome to Hebri',
    description: 'Choose Synapsek or connect your own AI provider to start chatting.',
    own: 'Use my own provider',
    ownHint: 'Connect an existing AI account, API key or local model.',
    synapsek: 'Use Synapsek',
    back: 'Back to connection choices',
    later: 'Set up later',
    laterHint:
      'You can explore Hebri now. Connect a provider before chatting. We’ll remind you next time you open Hebri.',
    browser:
      'Sign in and approve this device in your browser, then return here. New to Synapsek? Create an account first, then sign in here.',
    connect: 'Sign in and use Synapsek Auto',
    start: 'Start chatting'
  },
  it: {
    title: 'Benvenuto in Hebri',
    description: 'Scegli Synapsek o collega il tuo fornitore AI per iniziare a chattare.',
    own: 'Usa il mio fornitore',
    ownHint: 'Collega un account AI, una chiave API o un modello locale.',
    synapsek: 'Usa Synapsek',
    back: 'Torna alle opzioni di connessione',
    later: 'Configura più tardi',
    laterHint:
      'Puoi esplorare Hebri. Collega un fornitore prima di chattare. Te lo ricorderemo alla prossima apertura.',
    browser:
      'Accedi e autorizza questo dispositivo nel browser, poi torna qui. Non hai un account Synapsek? Crealo prima, poi accedi qui.',
    connect: 'Accedi e usa Synapsek Auto',
    start: 'Inizia a chattare'
  },
  de: {
    title: 'Willkommen bei Hebri',
    description: 'Wähle Synapsek oder verbinde deinen eigenen KI-Anbieter, um zu chatten.',
    own: 'Eigenen Anbieter verwenden',
    ownHint: 'Ein KI-Konto, einen API-Schlüssel oder ein lokales Modell verbinden.',
    synapsek: 'Synapsek verwenden',
    back: 'Zurück zur Verbindungsauswahl',
    later: 'Später einrichten',
    laterHint:
      'Du kannst Hebri erkunden. Verbinde vor dem Chatten einen Anbieter. Beim nächsten Öffnen erinnern wir dich.',
    browser:
      'Melde dich im Browser an, genehmige dieses Gerät und kehre hierher zurück. Neu bei Synapsek? Erstelle zuerst ein Konto und melde dich dann hier an.',
    connect: 'Anmelden und Synapsek Auto verwenden',
    start: 'Chat starten'
  },
  es: {
    title: 'Te damos la bienvenida a Hebri',
    description: 'Elige Synapsek o conecta tu proveedor de IA para empezar a chatear.',
    own: 'Usar mi proveedor',
    ownHint: 'Conecta una cuenta de IA, una clave API o un modelo local.',
    synapsek: 'Usar Synapsek',
    back: 'Volver a las opciones de conexión',
    later: 'Configurar más tarde',
    laterHint:
      'Puedes explorar Hebri. Conecta un proveedor antes de chatear. Te lo recordaremos cuando vuelvas a abrir Hebri.',
    browser:
      'Inicia sesión y autoriza este dispositivo en el navegador, luego vuelve aquí. ¿Eres nuevo? Crea primero una cuenta Synapsek y después inicia sesión aquí.',
    connect: 'Iniciar sesión y usar Synapsek Auto',
    start: 'Empezar a chatear'
  },
  fr: {
    title: 'Bienvenue dans Hebri',
    description: 'Choisissez Synapsek ou connectez votre fournisseur IA pour commencer à discuter.',
    own: 'Utiliser mon fournisseur',
    ownHint: 'Connectez un compte IA, une clé API ou un modèle local.',
    synapsek: 'Utiliser Synapsek',
    back: 'Retour aux choix de connexion',
    later: 'Configurer plus tard',
    laterHint:
      'Vous pouvez explorer Hebri. Connectez un fournisseur avant de discuter. Un rappel apparaîtra à la prochaine ouverture.',
    browser:
      'Connectez-vous et autorisez cet appareil dans votre navigateur, puis revenez ici. Nouveau sur Synapsek ? Créez un compte, puis connectez-vous ici.',
    connect: 'Se connecter et utiliser Synapsek Auto',
    start: 'Commencer à discuter'
  },
  ja: {
    title: 'Hebriへようこそ',
    description: 'Synapsekまたはご自身のAIプロバイダーを接続して、チャットを始めましょう。',
    own: '自分のプロバイダーを使う',
    ownHint: 'AIアカウント、APIキー、またはローカルモデルを接続します。',
    synapsek: 'Synapsekを使う',
    back: '接続方法の選択に戻る',
    later: '後で設定',
    laterHint: 'Hebriを見て回れます。チャットの前にプロバイダーを接続してください。次回起動時に再度ご案内します。',
    browser:
      'ブラウザーでログインしてこのデバイスを承認し、ここに戻ってください。初めての場合はSynapsekアカウントを作成してからここでログインします。',
    connect: 'ログインしてSynapsek Autoを使う',
    start: 'チャットを始める'
  },
  ru: {
    title: 'Добро пожаловать в Hebri',
    description: 'Выберите Synapsek или подключите своего ИИ-провайдера, чтобы начать общение.',
    own: 'Использовать своего провайдера',
    ownHint: 'Подключите аккаунт ИИ, API-ключ или локальную модель.',
    synapsek: 'Использовать Synapsek',
    back: 'Назад к выбору подключения',
    later: 'Настроить позже',
    laterHint: 'Можно изучить Hebri. Для чата подключите провайдера. При следующем запуске мы напомним об этом.',
    browser:
      'Войдите и разрешите доступ этому устройству в браузере, затем вернитесь сюда. Нет аккаунта Synapsek? Сначала создайте его, затем войдите здесь.',
    connect: 'Войти и использовать Synapsek Auto',
    start: 'Начать чат'
  },
  ar: {
    title: 'مرحبًا بك في Hebri',
    description: 'اختر Synapsek أو اربط مزود الذكاء الاصطناعي الخاص بك لبدء المحادثة.',
    own: 'استخدام مزودي الخاص',
    ownHint: 'اربط حساب ذكاء اصطناعي أو مفتاح API أو نموذجاً محلياً.',
    synapsek: 'استخدام Synapsek',
    back: 'العودة إلى خيارات الاتصال',
    later: 'الإعداد لاحقاً',
    laterHint: 'يمكنك استكشاف Hebri الآن. اربط مزوداً قبل الدردشة. سنذكرك عند فتح Hebri مجدداً.',
    browser:
      'سجّل الدخول ووافق على هذا الجهاز في المتصفح، ثم عد إلى هنا. جديد على Synapsek؟ أنشئ حساباً أولاً ثم سجّل الدخول هنا.',
    connect: 'تسجيل الدخول واستخدام Synapsek Auto',
    start: 'بدء الدردشة'
  },
  zh: {
    title: '欢迎使用 Hebri',
    description: '选择 Synapsek 或连接您自己的 AI 提供商，即可开始聊天。',
    own: '使用自己的提供商',
    ownHint: '连接已有的 AI 账户、API 密钥或本地模型。',
    synapsek: '使用 Synapsek',
    back: '返回连接选项',
    later: '稍后设置',
    laterHint: '现在可以浏览 Hebri。聊天前请连接提供商。下次打开 Hebri 时会再次提醒。',
    browser: '在浏览器中登录并批准此设备，然后返回这里。首次使用 Synapsek？请先创建账户，再回到这里登录。',
    connect: '登录并使用 Synapsek Auto',
    start: '开始聊天'
  },
  'zh-hant': {
    title: '歡迎使用 Hebri',
    description: '選擇 Synapsek 或連接您自己的 AI 供應商，即可開始聊天。',
    own: '使用自己的提供者',
    ownHint: '連接現有的 AI 帳戶、API 金鑰或本機模型。',
    synapsek: '使用 Synapsek',
    back: '返回連線選項',
    later: '稍後設定',
    laterHint: '現在可以瀏覽 Hebri。聊天前請連接提供者。下次開啟 Hebri 時會再次提醒。',
    browser: '在瀏覽器中登入並核准此裝置，然後返回這裡。首次使用 Synapsek？請先建立帳戶，再回到這裡登入。',
    connect: '登入並使用 Synapsek Auto',
    start: '開始聊天'
  }
}
