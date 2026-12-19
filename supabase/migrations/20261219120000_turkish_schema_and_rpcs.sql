-- BilimYo‘l Turkish Language Experience (CEFR A1–C2 + TYS B2–C1)
-- Part 1/4: Additive schema, course/skills/placement metadata, learner_lessons view & RPCs.
-- Preserves all existing courses, learner profiles, and progress.

ALTER TABLE public.lessons
  ADD COLUMN IF NOT EXISTS computer_content JSONB,
  ADD COLUMN IF NOT EXISTS physics_content JSONB,
  ADD COLUMN IF NOT EXISTS turkish_content JSONB;

ALTER TABLE public.roadmap_nodes
  ADD COLUMN IF NOT EXISTS module_id TEXT,
  ADD COLUMN IF NOT EXISTS module_title TEXT,
  ADD COLUMN IF NOT EXISTS can_do_objective TEXT,
  ADD COLUMN IF NOT EXISTS node_kind TEXT,
  ADD COLUMN IF NOT EXISTS is_checkpoint BOOLEAN DEFAULT false;

INSERT INTO public.courses (
  id, title, subject, description, icon_name, primary_color_hex, secondary_color_hex,
  total_students_estimate, is_active, starter_lesson_id, foundation_lesson_ids
) VALUES (
  'course_turkish_01',
  'Turk tili',
  'turkish',
  'Turk tilini 0 dan C2 va TYS B2–C1 gacha jonli dialoglar, neyral audio, karusel, qo‘shimcha vizualizatori va AI Suhbatdosh bilan o‘rganing.',
  'languages',
  '#E11D48',
  '#0284C7',
  0,
  true,
  NULL,
  ARRAY['lesson_tr_a1_01', 'lesson_tr_a1_02']::text[]
)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  subject = EXCLUDED.subject,
  description = EXCLUDED.description,
  icon_name = EXCLUDED.icon_name,
  primary_color_hex = EXCLUDED.primary_color_hex,
  secondary_color_hex = EXCLUDED.secondary_color_hex,
  is_active = true,
  foundation_lesson_ids = EXCLUDED.foundation_lesson_ids;

INSERT INTO public.skills (id, course_id, name, code, description, order_index, icon_name)
VALUES
  ('skill_tr_speaking', 'course_turkish_01', 'Konuşma va Jonli Muloqot', 'TR-SPEAK', 'Kundalik vaziyatlar, shadowing talaffuz va TYS og‘zaki muloqot ko‘nikmalari.', 1, 'Mic'),
  ('skill_tr_listening', 'course_turkish_01', 'Dinleme va Talaffuz', 'TR-LIST', 'Tabiiy turkcha dialoglar, urg‘u, unli uyg‘unligi va TYS tinglab tushunish.', 2, 'Headphones'),
  ('skill_tr_vocab', 'course_turkish_01', 'Vizual Lug‘at va Yalancı Eş Değerler', 'TR-VOCAB', 'Kontekstual so‘z boyligi, o‘zbekcha–turkcha soxta do‘stlar va idiomalar.', 3, 'Sparkles'),
  ('skill_tr_grammar', 'course_turkish_01', 'Interaktiv Grammatika va Qo‘shimchalar', 'TR-GRAM', 'Ünlü Uyumu, kelishiklar, zamonlar, fiilimsiler va çatı tizimi.', 4, 'Layers'),
  ('skill_tr_reading', 'course_turkish_01', 'Okuma va Matn Tahlili', 'TR-READ', 'A1 yozishmalardan C2 ilmiy-badiiy matnlar va TYS Okuma savollarigacha.', 5, 'BookOpen'),
  ('skill_tr_writing', 'course_turkish_01', 'Yazma va TYS Akademik Ifoda', 'TR-WRITE', 'Aniq imlo, rasmiy dilekçe, grafik sharhi va 200+ so‘zlik TYS esse yozish.', 6, 'PenTool')
ON CONFLICT (id) DO UPDATE SET
  course_id = EXCLUDED.course_id,
  name = EXCLUDED.name,
  code = EXCLUDED.code,
  description = EXCLUDED.description,
  order_index = EXCLUDED.order_index,
  icon_name = EXCLUDED.icon_name;

INSERT INTO public.questions (
  id, course_id, skill_id, text, context_snippet, options, correct_index,
  difficulty, explanation, formula_latex, audio_sim_text, audio_sim_speaker, is_placement
)
VALUES
  ('q_tr_place_01', 'course_turkish_01', 'skill_tr_speaking', 'Qo‘shningiz «Çok geçmiş olsun!» (Tezroq sog‘ayib keting!) deganda qaysi javob eng tabiiy?', 'Komşu: Duyduğuma göre biraz üşütmüşsünüz. Çok geçmiş olsun!
Siz: ___', '["Elinize sağlık, ben mühendisim.","Çok teşekkür ederim, sağ olun, şimdi daha iyiyim.","Afiyet olsun, yarın görüşürüz.","Hoş bulduk, hesap lütfen."]'::jsonb, 1, 'easy', '«Geçmiş olsun!» tilagiga «Teşekkür ederim, sağ olun!» deb javob qaytariladi.', NULL, NULL, NULL, true),
  ('q_tr_place_02', 'course_turkish_01', 'skill_tr_speaking', 'Klinikaga qo‘ng‘iroq qilib payshanbadagi qabulingizni jumaga ko‘chirishni xushmuomalalik bilan so‘rang:', 'Sekreter: Diş kliniği, buyurun nasıl yardımcı olabilirim?
Hasta: ___', '["Merhaba, perşembe günkü randevumu acaba cuma öğleden sonraya aldırabilir miyim?","Merhaba, perşembe günü dişçi nerede çalışıyormuş?","Merhaba, dün randevu aldım ama yarın hava çok güzel olacak.","Merhaba, perşembe günü gelmiyorum, cuma saat ikide oradayım."]'::jsonb, 0, 'medium', '«acaba ... aldırabilir miyim?» (ko‘chirtira olamanmi?) — B1 darajasidagi eng madaniy va tabiiy telefon murojaati.', NULL, NULL, NULL, true),
  ('q_tr_place_03', 'course_turkish_01', 'skill_tr_speaking', 'Iqtisodiy panelda hamkasb fikrini diplomatik e’tirof etib, muvozanatli C1 e’tiroz bildirish uchun eng munosib javobni tanlang:', 'Moderatör: İlk konuşmacı, küçük işletmeler için vergi indiriminin tek başına istihdamı iki katına çıkaracağını savundu. Sizin değerlendirmeniz nedir?', '["Bu fikir tamamen gereksiz, zaten hiçbir şirket vergi indirimine önem vermez.","Vergiler geçen ay arttı ama benim ofisim Beşiktaş''ta.","Evet, vergi indirimi çok güzel bir şey, herkese hayırlı olsun.","Bu önerinin kısa vadede maliyetleri hafifleteceğini kabul etmekle birlikte, mesleki eğitim ve kredi erişimi desteklenmeksizin istihdamda kalıcı bir sıçrama beklenemeyeceğini düşünüyorum."]'::jsonb, 3, 'hard', '«... kabul etmekle birlikte, ... desteklenmeksizin ...» — C1 akademik va diplomatik bahs nutqining eng yuksak qolipidir.', NULL, NULL, NULL, true),
  ('q_tr_place_04', 'course_turkish_01', 'skill_tr_listening', 'Audio suhbatga ko‘ra Ahmet kartasiga qancha yukladi va M2 metrosi qaysi perrondan jo‘naydi?', NULL, '["50 lira · 3-perrondan","200 lira · 1-perrondan","100 lira · 2-perrondan","100 lira · 4-perrondan"]'::jsonb, 2, 'easy', 'Emel «yüz lira yüklendi» (100 lira) va «ikinci perondan kalkıyor» (2-perrondan) dedi.', NULL, 'Ahmet: Merhaba, İstanbulkart''ıma yüz lira yüklemek istiyorum. M2 metrosu nereden kalkıyor?
Emel: Buyurun, yüz lira yüklendi. Merdivenden aşağı inin, M2 yeşil hat ikinci perondan kalkıyor.', 'Emel & Ahmet', true),
  ('q_tr_place_05', 'course_turkish_01', 'skill_tr_listening', 'Audiodialogga ko‘ra Emel va Ahmet nega bu dam olish kuni Bursaga borishga qaror qildi?', NULL, '["Bursadagi mehmonxonalar bepul ekanini do‘stlaridan eshitishdi","Emel havo sharida uchishdan qo‘rqishini aytdi","Kapadokyada kuchli shamol tufayli havo sharlari uchmasligi mumkin va Bursaga 2 soatda yetish osonroq","Kapadokyaga barcha avtobus chiptalari tugab qolgan"]'::jsonb, 2, 'medium', 'Ahmet Kapadokyada kuchli shamol («sert rüzgâr») sababli sharlar uchmasligi mumkinligini, Bursaga esa 2 soatda borish qulayligini aytgach, ular Kapadokyani mayga qoldirishdi.', NULL, 'Emel: Hafta sonu Kapadokya''ya mı gitsek yoksa Bursa''ya mı? Balon turu hep hayalimdi.
Ahmet: Hava durumuna baktım: cumartesi Kapadokya''da sert rüzgâr varmış, balonlar uçmayabilir. Bursa''ya ise deniz otobüsüyle iki saatte ulaşabiliyoruz.
Emel: Haklısın, o zaman balon turunu mayısa erteleyelim; bu hafta sonu Bursa''da Uludağ''ı ve tarihi hanları gezelim.', 'Emel & Ahmet', true),
  ('q_tr_place_06', 'course_turkish_01', 'skill_tr_listening', 'Podkast mehmonining «oysa» dan keyingi tahliliga ko‘ra ilmiy nashriyotdagi asosiy xavf nimada?', NULL, '["Sifatli taqriz jarayonini rag‘batlantirmasdan faqat maqolalar sonini oshirish ilmiy ishonchlilikni zaiflashtirishi mumkin","Tadqiqotchilar maqolalarni onlayn o‘qish imkoniyatidan butunlay mahrum bo‘lgan","Ilmiy jurnallar endi faqat bosma shaklda chop etilishi shart","Ochiq kirishli jurnallarda maqolalar soni so‘nggi besh yilda ikki baravar kamayib ketgan"]'::jsonb, 0, 'hard', 'Ahmet asosiy muammo sifatida hakamlar (taqriz) jarayonining sekinligini va sifatli taqrizni rag‘batlantirmay miqdorni oshirish ilmiy ishonchlilikka («bilimsel güvenilirliği») zarar yetkazishini ta’kidladi.', NULL, 'Emel: Bilim Yayıncılığı podcastimize hoş geldiniz. Hocam, açık erişimli dergilerin yaygınlaşması akademik üretimi hızlandırdı mı?
Ahmet: İlk verilere bakıldığında son beş yılda yayımlanan makale sayısı neredeyse iki katına çıktı; oysa asıl darboğaz erişim değil, hakem değerlendirme süreçlerinin yavaşlığı.
Ahmet: Nitelikli hakemliği kurumsal olarak ödüllendirmeksizin yalnızca yayın sayısını büyütmek, bilimsel güvenilirliği uzun vadede zedeleyebilir.', 'Emel & Ahmet', true),
  ('q_tr_place_07', 'course_turkish_01', 'skill_tr_vocab', '«Oshxonada sut gazda qiziyapti (isiyapti), ehtiyot bo‘l!» gapida «qizimoq» uchun qaysi turkcha fe’l to‘g‘ri qo‘llanadi?', NULL, '["Mutfakta süt ocakta kızıyor, dikkat et!","Mutfakta süt ocakta bekâr oluyor, dikkat et!","Mutfakta süt ocakta düşünüyor, dikkat et!","Mutfakta süt ocakta ısınıyor, dikkat et!"]'::jsonb, 3, 'easy', 'Isimoq / qizimoq (suyuqlik, xona) = «ısınmak»; «kızmak» esa asosan odamning jahli chiqishi!', NULL, NULL, NULL, true),
  ('q_tr_place_08', 'course_turkish_01', 'skill_tr_vocab', '«Bu billur guldonlar juda nozik (mo‘rt), qutiga ehtiyotlab joylashtiraylik» gapida «nazik» (xushmuomala) bilan adashtirmasdan qaysi sifatni tanlash kerak?', NULL, '["açıkgöz ve kurnaz","nazik ve kibar","hassas ve kırılgan","yaramaz ve inatçı"]'::jsonb, 2, 'medium', 'O‘zbekcha «nozik» buyumga nisbatan turkchada «hassas / ince / kırılgan» bo‘ladi; «nazik» esa odamning xushmuomalaligiga aytiladi.', NULL, NULL, NULL, true),
  ('q_tr_place_09', 'course_turkish_01', 'skill_tr_vocab', '«Foydalanuvchi ma’lumotlarini ruxsatsiz uchinchi tomon bilan bo‘lishish kasbiy etika me’yorlariga ___ (aslo mos kelmaydi / zid).» bo‘shliqqa qaysi C1 fe’li eng aniq?', NULL, '["katlanıyor","rastlıyor","bağdaşmıyor","sığınıyor"]'::jsonb, 2, 'hard', '«... ile bağdaşmamak» — ikki tamoyil yoki xatti-harakat bir-biriga mutlaqo zid ekanini bildiruvchi yuksak C1 fe’lidir.', NULL, NULL, NULL, true),
  ('q_tr_place_10', 'course_turkish_01', 'skill_tr_grammar', '«Alining yangi mashinasi ko‘k rangda» gapida 3-shaxs egalik («s» bog‘lovchi harfi bilan) va qaratqich kelishigi to‘g‘ri berilgan variantni tanlang:', NULL, '["Ali''in yeni arabaı mavi.","Ali''de yeni arabası mavi.","Ali''nin yeni arabayı mavi.","Ali''nin yeni arabası mavi."]'::jsonb, 3, 'easy', 'Unli bilan tugagan «Ali» ga qaratqich «-nin» (n bog‘lovchi), «araba» ga esa 3-shaxs egalik «-sı» (s bog‘lovchi) qo‘shiladi: Ali''nin arabası.', NULL, NULL, NULL, true),
  ('q_tr_place_11', 'course_turkish_01', 'skill_tr_grammar', '«Uyga qaytishim bilanoq senga qo‘ng‘iroq qilaman» ma’nosini beruvchi payt ravishdoshi (-ınca / -r ... -maz) qaysi variantda to‘g‘ri?', NULL, '["Eve döner dönmez seni arayacağım.","Eve döndüğüm için seni aramadım.","Eve dönmeden önce seni aradım.","Eve dönerek seni arayacağım."]'::jsonb, 0, 'medium', '«-r ... -maz» («döner dönmez») bir ish-harakat tugashi bilanoq darhol ikkinchisi boshlanishini bildiradi.', NULL, NULL, NULL, true),
  ('q_tr_place_12', 'course_turkish_01', 'skill_tr_grammar', '«Ma’lumotlarni yod olishdan ko‘ra ularni tanqidiy tahlil qilish muhimroq» gapida C1 «-maktan ziyade» konstruksiyasi qaysi variantda benuqson?', NULL, '["Bilgiyi ezberlemekle ziyade eleştirel biçimde çözümlemek daha önemlidir.","Bilgiyi ezberlemekten ziyade eleştirel biçimde çözümlemek daha önemlidir.","Bilgiyi ezberlemeye ziyade eleştirel biçimde çözümlemek daha önemlidir.","Bilgiyi ezberlemeden ziyade eleştirel biçimde çözümlemiş önemlidir."]'::jsonb, 1, 'hard', '«Ziyade» chiqish kelishigi (-dan/-tan) bilan boshqariladi: «ezberlemek + ten ziyade» (jarangsiz k → t!).', NULL, NULL, NULL, true),
  ('q_tr_place_13', 'course_turkish_01', 'skill_tr_reading', 'Muzey qoidalariga ko‘ra talaba chorshanba kuni bepul kirishi uchun nima qilishi kerak va muzey qaysi kuni yopiq?', 'MÜZE ZİYARET BİLGİLERİ: Müze pazartesi günleri kapalıdır. Salı–pazar 09.00–18.00 arası açıktır. Öğrenciler çarşamba günleri kimlik göstererek ücretsiz girebilir; sesli rehber ücreti kırk liradır.', '["Oldindan telefon qilishi kerak · seshanba kuni yopiq","40 lira to‘lashi kerak · yakshanba kuni yopiq","Talabalik guvohnomasini ko‘rsatishi kerak · dushanba kuni yopiq","Faqat soat 18:00 dan keyin kelishi kerak · juma kuni yopiq"]'::jsonb, 2, 'easy', 'Matnda «pazartesi günleri kapalıdır» (dushanba yopiq) va «kimlik göstererek ücretsiz girebilir» (guvohnoma ko‘rsatib bepul) deyilgan.', NULL, NULL, NULL, true),
  ('q_tr_place_14', 'course_turkish_01', 'skill_tr_reading', 'Yangilik matniga ko‘ra mobil ilova orqali stol band qilish nima uchun majburiy qilingan?', 'KÜLTÜR HABERİ: İstanbul''da 24 saat açık hizmet veren belediye kütüphaneleri özellikle sınav dönemlerinde rekor doluluk oranına ulaşıyor. Yer sıkıntısını önlemek için mobil uygulama üzerinden masa rezervasyonu zorunlu kılındı; ayrıca gece yarısı öğrencilere ücretsiz sıcak çorba ikram ediliyor.', '["Yarim tunda tarqatiladigan sho‘rva haqini oldindan undirish uchun","Faqat sayyohlarning kirishini cheklash uchun","Kutubxonalarni kechasi soat 22:00 da yopish uchun","Imtihon davrlaridagi rekord bandlik tufayli joy yetishmovchiligining oldini olish uchun"]'::jsonb, 3, 'medium', 'Matnda «Yer sıkıntısını önlemek için mobil uygulama üzerinden masa rezervasyonu zorunlu kılındı» (joy tanqisligining oldini olish uchun) deb aniq yozilgan.', NULL, NULL, NULL, true),
  ('q_tr_place_15', 'course_turkish_01', 'skill_tr_reading', 'Parchaga ko‘ra ko‘p vazifani bir vaqtda bajarish (çoklu görev) nega aslida samaradorlikni pasaytiradi?', 'BİLİŞSEL PSİKOLOJİ NOTU: Aynı anda birden fazla görevle ilgilenmek (çoklu görev), pek çok çalışana daha üretken olduğu izlenimini verse de beyin aslında görevleri eşzamanlı yürütmez; aksine hızla birinden diğerine sıçrar. Her sıçramada oluşan «geçiş maliyeti», derin odaklanma süresini aşındırır ve hata payını belirgin biçimde yükseltir.', '["Miya vazifalarni bir paytda bajarmay tez-tez sakragani uchun har safar «o‘tish narxi» paydo bo‘lib diqqatni yemiradi va yanglishish ehtimolini oshiradi","Texnologik vositalar diqqatni jamlashga mutlaqo yordam bermaydi","Miya bir kunda faqat bitta oddiy vazifani bajarishga qodir","Ko‘p vazifa bilan shug‘ullanuvchilar o‘zlarini har doim sekin ishlayotgandek his qiladi"]'::jsonb, 0, 'hard', 'Matn miya «eşzamanlı yürütmez; hızla sıçrar» deydi va har sakrashdagi «geçiş maliyeti» chuqur diqqatni yemirib xatoni oshirishini asoslaydi.', NULL, NULL, NULL, true),
  ('q_tr_place_16', 'course_turkish_01', 'skill_tr_writing', 'Atoqli shahar nomlariga qo‘shimcha ulash (apostrof va FıSTıKÇı ŞaHaP qoidasi) qaysi gapda to‘g‘ri yozilgan?', NULL, '["Yarın Kars''tan Ankara''a hızlı trenle gideceğim.","Yarın Kars''tan Ankara''ya hızlı trenle gideceğim.","Yarın Karstan Ankaraya hızlı trenle gideceğim.","Yarın Kars''dan Ankara''ya hızlı trenle gideceğim."]'::jsonb, 1, 'easy', '1) Atoqli otga kelishik apostrof bilan qo‘shiladi, 2) «Kars» jarangsiz «s» bilan tugaydi → «Kars''tan», 3) «Ankara» unli bilan tugaydi → «y» bog‘lovchi bilan «Ankara''ya».', NULL, NULL, NULL, true),
  ('q_tr_place_17', 'course_turkish_01', 'skill_tr_writing', 'Ishga ariza (iş başvurusu) bo‘yicha yuborilgan rasmiy elektron xatning eng professional B2 yakun jumlasini tanlang:', NULL, '["İş ilanını gördüm, çok beğendim, hadi görüşürüz!","CV dosyamı attım, hemen bakıp beni ararsanız süper olur.","Öz geçmişim ekte bilgilerinize sunulmuştur; ilginiz için teşekkür eder, olumlu dönüşünüzü beklerim.","Öz geçmişimi okumadan karar vermeyin lütfen, kolay gelsin."]'::jsonb, 2, 'medium', '«ekte bilgilerinize sunulmuştur; ilginiz için teşekkür eder, olumlu dönüşünüzü beklerim» — turk ishbilarmonlik yozishmasining B2 standart yakunidir.', NULL, NULL, NULL, true),
  ('q_tr_place_18', 'course_turkish_01', 'skill_tr_writing', 'Akademik esseda «oysaki» (SOMBAHÇEMİ), «de/da» bog‘lovchisi va nuqtali vergul (;) imlosi qaysi variantda to‘liq benuqson?', NULL, '["İlk tasarımda maliyetler düşük öngörülmüştü; oysa ki saha verileri bakım giderlerininde hızla arttığını gösterdi.","İlk tasarım da maliyetler düşük öngörülmüştü; oysa ki saha verileri bakım giderlerinin de hızla arttığını gösterdi.","İlk tasarımda maliyetler düşük öngörülmüştü; oysaki saha verileri bakım giderlerinin te hızla arttığını gösterdi.","İlk tasarımda maliyetler düşük öngörülmüştü; oysaki saha verileri bakım giderlerinin de hızla arttığını gösterdi."]'::jsonb, 3, 'hard', '1) «tasarımda» (kelishik, qo‘shib), 2) «oysaki» (SOMBAHÇEMİ istisnosi, qo‘shib), 3) «giderlerinin de» (bog‘lovchi, alohida va «te» ga aylanmaydi).', NULL, NULL, NULL, true)
ON CONFLICT (id) DO UPDATE SET
  course_id = EXCLUDED.course_id,
  skill_id = EXCLUDED.skill_id,
  text = EXCLUDED.text,
  context_snippet = EXCLUDED.context_snippet,
  options = EXCLUDED.options,
  correct_index = EXCLUDED.correct_index,
  difficulty = EXCLUDED.difficulty,
  explanation = EXCLUDED.explanation,
  audio_sim_text = EXCLUDED.audio_sim_text,
  audio_sim_speaker = EXCLUDED.audio_sim_speaker,
  is_placement = true;

-- Strip acceptedAnswers alongside existing answer keys in learner-visible JSON
CREATE OR REPLACE FUNCTION public.sanitize_learner_content(p_value jsonb)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF jsonb_typeof(p_value) = 'object' THEN
    RETURN COALESCE((SELECT jsonb_object_agg(key, public.sanitize_learner_content(value))
      FROM jsonb_each(p_value)
      WHERE key NOT IN (
        'correct_index', 'correctIndex', 'correct_option', 'correctOption',
        'correct_option_id', 'correctOptionId', 'correct_answer', 'correctAnswer',
        'answer_index', 'answerIndex', 'answer',
        'acceptedAnswers', 'accepted_answers',
        'explanation', 'explanationRu', 'explanation_ru',
        'explanations', 'explanationsRu', 'explanations_ru',
        'mistakeFeedbackByOption', 'mistake_feedback_by_option', 'provenance'
      )), '{}'::jsonb);
  ELSIF jsonb_typeof(p_value) = 'array' THEN
    RETURN COALESCE((SELECT jsonb_agg(public.sanitize_learner_content(value) ORDER BY ordinal)
      FROM jsonb_array_elements(p_value) WITH ORDINALITY AS item(value, ordinal)), '[]'::jsonb);
  END IF;
  RETURN p_value;
END;
$$;

-- Append turkish_content as column 18 preserving columns 1..17 identically
CREATE OR REPLACE VIEW public.learner_lessons AS
SELECT l.id, l.course_id, l.skill_id, l.title, l.summary, l.estimated_minutes,
  CASE WHEN gate.is_locked THEN '[]'::jsonb ELSE public.sanitize_learner_content(l.steps) END AS steps,
  CASE WHEN NOT gate.is_locked THEN public.sanitize_learner_content(l.reinforcement_exercise) END AS reinforcement_exercise,
  l.is_published, l.is_archived, l.created_at, l.updated_at, gate.is_locked, l.title_ru, l.summary_ru,
  CASE WHEN NOT gate.is_locked THEN public.sanitize_learner_content(l.computer_content) END AS computer_content,
  CASE WHEN NOT gate.is_locked THEN public.sanitize_learner_content(l.physics_content) END AS physics_content,
  CASE WHEN NOT gate.is_locked THEN public.sanitize_learner_content(l.turkish_content) END AS turkish_content
FROM public.lessons l
CROSS JOIN LATERAL (SELECT l.course_id = 'course_math_01' AND NOT public.can_open_math_lesson(l.id) AS is_locked OFFSET 0) gate
WHERE l.is_published AND NOT l.is_archived;

-- Helper for Turkish-aware text normalization (İ -> i, I -> ı)
CREATE OR REPLACE FUNCTION bilimyol_private.normalize_answer_text(p_text text, p_course_id text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v text := COALESCE(p_text, '');
BEGIN
  v := btrim(v);
  v := replace(v, ',', ' ');
  v := translate(v, E'\u2019\u2018\u0060\u00B4\u02BB\u02BC', repeat('''', 6));
  IF p_course_id = 'course_turkish_01' THEN
    v := replace(replace(v, 'İ', 'i'), 'I', 'ı');
  END IF;
  v := lower(v);
  v := replace(v, E'\u0307', '');
  v := regexp_replace(v, '\s+', ' ', 'g');
  v := regexp_replace(v, '[\s.,!?;]+$', '', 'g');
  RETURN btrim(v);
END;
$$;

-- Extend server-side answer grading for rich lesson question types (fill_blank, text_input, word_match, sentence_order, speaking_prompt, writing_prompt)
CREATE OR REPLACE FUNCTION bilimyol_private.submit_answer_attempt(
  p_user_id uuid,
  p_course_id text,
  p_skill_id text,
  p_lesson_id text,
  p_question_id text,
  p_selected_index integer,
  p_selected_text text,
  p_idempotency_key text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_caller_uid UUID;
  v_existing_id UUID;
  v_existing_is_correct BOOLEAN;
  v_question_course TEXT;
  v_question_skill TEXT;
  v_correct_index INT;
  v_explanation TEXT;
  v_options JSONB;
  v_question_json JSONB;
  v_qtype TEXT;
  v_eval_mode TEXT;
  v_norm_input TEXT;
  v_parsed_json JSONB;
  v_is_correct BOOLEAN := false;
  v_unique_total INT;
  v_unique_correct INT;
  v_new_skill_score INT;
  v_overall_score INT := 0;
  v_mastery_level TEXT;
  v_xp_delta INT := 0;
  v_total_xp INT := 0;
  v_award JSONB;
  v_eff_idempotency TEXT;
  v_today DATE;
BEGIN
  v_caller_uid := auth.uid();
  IF v_caller_uid IS NULL THEN
    RAISE EXCEPTION 'Xavfsizlik qoidasi: javob topshirish uchun autentifikatsiya talab qilinadi.'
      USING ERRCODE = '42501';
  END IF;

  IF p_user_id IS DISTINCT FROM v_caller_uid THEN
    RAISE EXCEPTION 'Xavfsizlik qoidasi: boshqa foydalanuvchi nomidan javob topshirish taqiqlanadi.'
      USING ERRCODE = '42501';
  END IF;

  v_today := (now() AT TIME ZONE 'Asia/Tashkent')::date;
  IF NULLIF(btrim(p_course_id), '') IS NULL OR NULLIF(btrim(p_skill_id), '') IS NULL
     OR NULLIF(btrim(p_lesson_id), '') IS NULL OR NULLIF(btrim(p_question_id), '') IS NULL
     OR p_selected_index IS NULL OR p_selected_index < 0 THEN
    RAISE EXCEPTION 'Javob konteksti yoki indeksi noto‘g‘ri.' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('learning:' || p_user_id::TEXT, 0));
  v_eff_idempotency := COALESCE(p_idempotency_key, p_lesson_id || ':' || p_question_id || ':' || p_selected_index::text);
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::TEXT || ':' || v_eff_idempotency, 0));

  SELECT id, is_correct
  INTO v_existing_id, v_existing_is_correct
  FROM public.answer_attempts
  WHERE user_id = p_user_id AND idempotency_key = v_eff_idempotency
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.answer_attempts WHERE id = v_existing_id
        AND (course_id IS DISTINCT FROM p_course_id OR skill_id IS DISTINCT FROM p_skill_id
          OR lesson_id IS DISTINCT FROM p_lesson_id OR question_id IS DISTINCT FROM p_question_id
          OR selected_index IS DISTINCT FROM p_selected_index)
    ) THEN
      RAISE EXCEPTION 'Idempotency kaliti boshqa javob uchun ishlatilgan.' USING ERRCODE = '22023';
    END IF;
    SELECT COALESCE(score, 50) INTO v_new_skill_score
    FROM public.learner_skill_scores
    WHERE user_id = p_user_id AND course_id = p_course_id AND skill_id = p_skill_id;

    SELECT COALESCE(ROUND(AVG(score)), 50) INTO v_overall_score
    FROM public.learner_skill_scores
    WHERE user_id = p_user_id AND course_id = p_course_id;

    SELECT COALESCE(xp, 0) INTO v_total_xp
    FROM public.gamification_profiles
    WHERE user_id = p_user_id;

    SELECT explanation INTO v_explanation
    FROM public.questions WHERE id = p_question_id;

    RETURN jsonb_build_object(
      'is_correct', v_existing_is_correct,
      'explanation', COALESCE(v_explanation, 'Javob avval qayd etilgan.'),
      'new_skill_score', COALESCE(v_new_skill_score, 50),
      'overall_score', COALESCE(v_overall_score, 50),
      'xp_awarded', 0,
      'total_xp', v_total_xp,
      'already_processed', true
    );
  END IF;

  -- Authoritative lookup
  SELECT course_id, skill_id, correct_index, explanation, options
  INTO v_question_course, v_question_skill, v_correct_index, v_explanation, v_options
  FROM public.questions
  WHERE id = p_question_id;

  IF v_question_course IS NULL THEN
    SELECT gl.course_id, gl.skill_id,
           COALESCE(elem->>'correct_index', elem->>'correctIndex')::INT,
           elem->>'explanation',
           elem->'options',
           elem
    INTO v_question_course, v_question_skill, v_correct_index, v_explanation, v_options, v_question_json
    FROM public.generated_lessons gl,
         jsonb_array_elements(
           CASE WHEN jsonb_typeof(gl.questions) = 'array' THEN gl.questions ELSE '[]'::jsonb END
         ) AS elem
    WHERE elem->>'id' = p_question_id
    LIMIT 1;
  END IF;

  IF v_question_course IS NULL THEN
    SELECT l.course_id, l.skill_id,
           COALESCE(nested.question_elem->>'correct_index', nested.question_elem->>'correctIndex')::INT,
           nested.question_elem->>'explanation',
           nested.question_elem->'options',
           nested.question_elem
    INTO v_question_course, v_question_skill, v_correct_index, v_explanation, v_options, v_question_json
    FROM public.lessons l,
         jsonb_array_elements(
           CASE WHEN jsonb_typeof(l.steps) = 'array' THEN l.steps ELSE '[]'::jsonb END
         ) AS step_elem,
         LATERAL (
           SELECT COALESCE(step_elem->'interactiveQuestion', step_elem->'interactive_question') AS question_elem
         ) nested
    WHERE jsonb_typeof(nested.question_elem) = 'object'
      AND nested.question_elem->>'id' = p_question_id
    LIMIT 1;
  END IF;

  IF v_question_course IS NULL THEN
    SELECT l.course_id, l.skill_id,
           COALESCE(l.reinforcement_exercise->>'correct_index', l.reinforcement_exercise->>'correctIndex')::INT,
           l.reinforcement_exercise->>'explanation',
           l.reinforcement_exercise->'options',
           l.reinforcement_exercise
    INTO v_question_course, v_question_skill, v_correct_index, v_explanation, v_options, v_question_json
    FROM public.lessons l
    WHERE jsonb_typeof(l.reinforcement_exercise) = 'object'
      AND l.reinforcement_exercise->>'id' = p_question_id
    LIMIT 1;
  END IF;

  v_qtype := COALESCE(v_question_json->>'questionType', v_question_json->>'question_type', 'multiple_choice');
  v_eval_mode := COALESCE(v_question_json->>'evaluationMode', v_question_json->>'evaluation_mode', 'deterministic');

  IF v_question_course IS NULL THEN
    v_is_correct := false;
    v_explanation := 'Savol server bazasida topilmadi. Xavfsizlik yuzasidan noto‘g‘ri deb belgilandi.';
  ELSIF v_question_course <> p_course_id OR v_question_skill <> p_skill_id THEN
    RAISE EXCEPTION 'Savol kurs yoki ko‘nikma kontekstiga mos emas.' USING ERRCODE = '22023';
  ELSIF v_correct_index IS NOT NULL THEN
    IF v_options IS NULL
       OR p_selected_index IS NULL
       OR p_selected_index < 0
       OR p_selected_index >= jsonb_array_length(v_options) THEN
      RAISE EXCEPTION 'Tanlangan javob indeksi noto‘g‘ri.' USING ERRCODE = '22023';
    END IF;
    v_is_correct := (p_selected_index = v_correct_index);
  ELSIF v_qtype IN ('fill_blank', 'text_input') AND jsonb_typeof(COALESCE(v_question_json->'acceptedAnswers', v_question_json->'accepted_answers')) = 'array' THEN
    v_norm_input := bilimyol_private.normalize_answer_text(p_selected_text, p_course_id);
    v_is_correct := v_norm_input <> '' AND EXISTS (
      SELECT 1
      FROM jsonb_array_elements_text(COALESCE(v_question_json->'acceptedAnswers', v_question_json->'accepted_answers')) AS cand(val)
      WHERE bilimyol_private.normalize_answer_text(cand.val, p_course_id) = v_norm_input
    );
  ELSIF v_qtype = 'word_match' AND jsonb_typeof(COALESCE(v_question_json->'matchPairs', v_question_json->'match_pairs')) = 'array' THEN
    BEGIN
      v_parsed_json := p_selected_text::jsonb;
    EXCEPTION WHEN others THEN
      v_parsed_json := '{}'::jsonb;
    END;
    v_is_correct := jsonb_typeof(v_parsed_json) = 'object' AND NOT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(COALESCE(v_question_json->'matchPairs', v_question_json->'match_pairs')) AS pair(elem)
      WHERE COALESCE(v_parsed_json->>(pair.elem->>'id'), '') <> (pair.elem->>'id')
        AND bilimyol_private.normalize_answer_text(v_parsed_json->>(pair.elem->>'id'), p_course_id)
            IS DISTINCT FROM bilimyol_private.normalize_answer_text(pair.elem->>'right', p_course_id)
    );
  ELSIF v_qtype = 'sentence_order' AND jsonb_typeof(COALESCE(v_question_json->'orderedTokens', v_question_json->'ordered_tokens')) = 'array' THEN
    BEGIN
      v_parsed_json := p_selected_text::jsonb;
    EXCEPTION WHEN others THEN
      v_parsed_json := '[]'::jsonb;
    END;
    IF jsonb_typeof(v_parsed_json) = 'array' THEN
      SELECT bilimyol_private.normalize_answer_text(string_agg(val, ' ' ORDER BY ord), p_course_id)
      INTO v_norm_input
      FROM jsonb_array_elements_text(v_parsed_json) WITH ORDINALITY AS t(val, ord);
    ELSE
      v_norm_input := bilimyol_private.normalize_answer_text(p_selected_text, p_course_id);
    END IF;
    v_is_correct := v_norm_input <> '' AND (
      v_norm_input = (
        SELECT bilimyol_private.normalize_answer_text(string_agg(val, ' ' ORDER BY ord), p_course_id)
        FROM jsonb_array_elements_text(COALESCE(v_question_json->'orderedTokens', v_question_json->'ordered_tokens')) WITH ORDINALITY AS t(val, ord)
      )
      OR (
        jsonb_typeof(COALESCE(v_question_json->'acceptedAnswers', v_question_json->'accepted_answers')) = 'array'
        AND EXISTS (
          SELECT 1
          FROM jsonb_array_elements_text(COALESCE(v_question_json->'acceptedAnswers', v_question_json->'accepted_answers')) AS cand(val)
          WHERE bilimyol_private.normalize_answer_text(cand.val, p_course_id) = v_norm_input
        )
      )
    );
  ELSIF v_eval_mode = 'self_assessed' OR v_qtype IN ('speaking_prompt', 'writing_prompt') THEN
    BEGIN
      v_parsed_json := p_selected_text::jsonb;
      v_is_correct := length(btrim(COALESCE(v_parsed_json->>'response', ''))) >= 3;
    EXCEPTION WHEN others THEN
      v_is_correct := length(btrim(COALESCE(p_selected_text, ''))) >= 3;
    END;
  ELSE
    v_is_correct := false;
    v_explanation := 'Savol server bazasida noto‘g‘ri sozlangan.';
  END IF;

  INSERT INTO public.answer_attempts (
    user_id, course_id, skill_id, lesson_id, question_id,
    selected_index, selected_answer, is_correct, idempotency_key, created_at
  )
  VALUES (
    p_user_id, p_course_id, p_skill_id, p_lesson_id, p_question_id,
    p_selected_index, p_selected_text, v_is_correct, v_eff_idempotency, now()
  );

  SELECT COUNT(*), COUNT(*) FILTER (WHERE is_correct = true)
  INTO v_unique_total, v_unique_correct
  FROM (
    SELECT DISTINCT ON (question_id) question_id, is_correct
    FROM public.answer_attempts
    WHERE user_id = p_user_id AND course_id = p_course_id AND skill_id = p_skill_id
    ORDER BY question_id, created_at DESC, id DESC
  ) latest;

  IF v_unique_total > 0 THEN
    v_new_skill_score := ROUND((v_unique_correct::NUMERIC / v_unique_total::NUMERIC) * 100);
  ELSE
    v_new_skill_score := CASE WHEN v_is_correct THEN 100 ELSE 0 END;
  END IF;

  v_new_skill_score := GREATEST(0, LEAST(100, v_new_skill_score));

  SELECT GREATEST(v_new_skill_score, COALESCE(MAX(after_score), 0))
  INTO v_new_skill_score FROM public.reinforcement_attempts
  WHERE user_id = p_user_id AND course_id = p_course_id AND skill_id = p_skill_id AND is_correct;

  IF v_new_skill_score < 40 THEN
    v_mastery_level := 'needs_remediation';
  ELSIF v_new_skill_score < 60 THEN
    v_mastery_level := 'developing';
  ELSIF v_new_skill_score < 80 THEN
    v_mastery_level := 'proficient';
  ELSE
    v_mastery_level := 'mastered';
  END IF;

  INSERT INTO public.learner_skill_scores (
    user_id, course_id, skill_id, score, mastery_level, attempt_count, last_updated
  )
  VALUES (
    p_user_id, p_course_id, p_skill_id, v_new_skill_score, v_mastery_level, v_unique_total, now()
  )
  ON CONFLICT (user_id, course_id, skill_id) DO UPDATE SET
    score = EXCLUDED.score,
    mastery_level = EXCLUDED.mastery_level,
    attempt_count = EXCLUDED.attempt_count,
    last_updated = now();

  SELECT COALESCE(ROUND(AVG(score)), v_new_skill_score)
  INTO v_overall_score
  FROM public.learner_skill_scores
  WHERE user_id = p_user_id AND course_id = p_course_id;

  IF v_is_correct THEN
    v_award := public.award_xp(2, 'answer_correct_' || p_question_id);
    v_xp_delta := CASE WHEN (v_award->>'awarded')::BOOLEAN THEN 2 ELSE 0 END;
  ELSE
    v_xp_delta := 0;
  END IF;

  INSERT INTO public.gamification_profiles (user_id, xp, streak_days, last_activity_date, updated_at)
  VALUES (p_user_id, 0, 1, v_today, now())
  ON CONFLICT (user_id) DO UPDATE SET
    streak_days = CASE
      WHEN gamification_profiles.last_activity_date = v_today
        THEN GREATEST(gamification_profiles.streak_days, 1)
      WHEN gamification_profiles.last_activity_date = (v_today - INTERVAL '1 day')
        THEN gamification_profiles.streak_days + 1
      ELSE 1
    END,
    last_activity_date = v_today,
    updated_at = now();

  SELECT xp INTO v_total_xp
  FROM public.gamification_profiles
  WHERE user_id = p_user_id;

  INSERT INTO public.daily_learning_stats (
    user_id, activity_date, questions_answered, correct_answers,
    accuracy_percent, xp_earned, overall_score, updated_at
  )
  VALUES (
    p_user_id, v_today, 1,
    (CASE WHEN v_is_correct THEN 1 ELSE 0 END),
    (CASE WHEN v_is_correct THEN 100 ELSE 0 END),
    v_xp_delta, v_overall_score, now()
  )
  ON CONFLICT (user_id, activity_date) DO UPDATE SET
    questions_answered = daily_learning_stats.questions_answered + 1,
    correct_answers = daily_learning_stats.correct_answers + (CASE WHEN v_is_correct THEN 1 ELSE 0 END),
    accuracy_percent = ROUND(((daily_learning_stats.correct_answers + (CASE WHEN v_is_correct THEN 1 ELSE 0 END))::NUMERIC / (daily_learning_stats.questions_answered + 1)::NUMERIC) * 100),
    xp_earned = daily_learning_stats.xp_earned + v_xp_delta,
    overall_score = v_overall_score,
    updated_at = now();

  RETURN jsonb_build_object(
    'is_correct', v_is_correct,
    'explanation', COALESCE(v_explanation, 'To‘g‘ri yechim.'),
    'new_skill_score', v_new_skill_score,
    'overall_score', v_overall_score,
    'xp_awarded', v_xp_delta,
    'total_xp', v_total_xp,
    'total_attempts', v_unique_total,
    'correct_attempts', v_unique_correct,
    'already_processed', false
  );
END;
$$;

-- Include course_turkish_01 in the prerequisite + 80% accuracy completion gate
CREATE OR REPLACE FUNCTION public.complete_lesson(p_lesson_id TEXT, p_course_id TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_course TEXT;
  v_skill TEXT;
  v_questions TEXT[];
  v_question TEXT;
  v_total INT;
  v_correct INT;
  v_award JSONB;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('learning:' || v_uid::TEXT, 0));
  IF p_course_id = 'course_math_01' THEN
    SELECT n.course_id INTO v_course FROM bilimyol_private.math_progression(v_uid) n
    WHERE n.target_lesson_id = p_lesson_id AND n.status = 'completed';
    IF v_course IS NULL THEN
      IF public.can_open_math_lesson(p_lesson_id) THEN
        RAISE EXCEPTION 'Darsni yakunlash uchun ikkala tekshiruvdagi mashqlarni bajaring va ishlangan misolni qayta ko‘ring.' USING ERRCODE = '42501';
      END IF;
      RAISE EXCEPTION 'Avval tayanch mavzularni o‘zlashtiring.' USING ERRCODE = '42501';
    END IF;
  ELSIF p_course_id IN ('course_computer_literacy_01', 'course_physics_01', 'course_turkish_01') THEN
    SELECT lesson.course_id, lesson.skill_id, ARRAY(
      SELECT COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id'
      FROM jsonb_array_elements(lesson.steps) AS item(step)
      WHERE NULLIF(COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id', '') IS NOT NULL
    ) INTO v_course, v_skill, v_questions
    FROM public.lessons lesson WHERE lesson.id = p_lesson_id
      AND lesson.course_id = p_course_id AND lesson.is_published AND NOT lesson.is_archived;
    IF v_course IS DISTINCT FROM p_course_id OR COALESCE(cardinality(v_questions), 0) = 0 THEN
      RAISE EXCEPTION 'Dars kursda topilmadi yoki savollari yo‘q.' USING ERRCODE = '22023';
    END IF;
    IF NOT (
      p_course_id = 'course_turkish_01'
      AND p_lesson_id IN ('lesson_tr_a2_01', 'lesson_tr_b1_01', 'lesson_tr_b2_01', 'lesson_tr_c1_01')
      AND EXISTS (
        SELECT 1 FROM public.placement_attempts pa
        WHERE pa.user_id = v_uid AND pa.course_id = 'course_turkish_01'
      )
    ) AND NOT EXISTS (
      SELECT 1 FROM public.roadmap_nodes node
      WHERE node.course_id = v_course AND node.target_lesson_id = p_lesson_id AND node.is_active
        AND NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements_text(COALESCE(node.prerequisites, '[]'::jsonb)) AS required(node_id)
          WHERE NOT EXISTS (
            SELECT 1 FROM public.roadmap_nodes prerequisite
            JOIN public.lesson_progress progress ON progress.lesson_id = prerequisite.target_lesson_id
              AND progress.user_id = v_uid AND progress.course_id = v_course AND progress.status = 'completed'
            WHERE prerequisite.id = required.node_id AND prerequisite.course_id = v_course
          )
        )
    ) THEN RAISE EXCEPTION 'Avval oldingi darslarni yakunlang.' USING ERRCODE = '42501'; END IF;
    SELECT cardinality(v_questions), COUNT(*) FILTER (WHERE latest.is_correct)
      INTO v_total, v_correct
    FROM unnest(v_questions) AS required(question_id)
    LEFT JOIN LATERAL (
      SELECT attempt.is_correct FROM public.answer_attempts attempt
      WHERE attempt.user_id = v_uid AND attempt.course_id = v_course AND attempt.skill_id = v_skill
        AND attempt.lesson_id = p_lesson_id AND attempt.question_id = required.question_id
      ORDER BY attempt.created_at DESC, attempt.id DESC LIMIT 1
    ) latest ON true;
    IF v_total IS NULL OR v_total = 0 OR v_correct < CEIL(v_total * 0.8)::INT THEN
      RAISE EXCEPTION 'Darsni yakunlash uchun kamida 80 foiz savolga to‘g‘ri javob bering.' USING ERRCODE = '42501';
    END IF;
  ELSE
    SELECT l.course_id, l.skill_id, ARRAY(
      SELECT COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id'
      FROM jsonb_array_elements(l.steps) AS item(step)
      WHERE NULLIF(COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id', '') IS NOT NULL
    ) INTO v_course, v_skill, v_questions
    FROM public.lessons l WHERE l.id = p_lesson_id AND l.is_published AND NOT l.is_archived;
    IF v_course IS NOT NULL AND COALESCE(cardinality(v_questions), 0) = 0 THEN
      SELECT ARRAY[l.reinforcement_exercise->>'id'] INTO v_questions FROM public.lessons l
      WHERE l.id = p_lesson_id AND NULLIF(l.reinforcement_exercise->>'id', '') IS NOT NULL;
    END IF;
    IF v_course IS NULL THEN
      SELECT course_id, skill_id, ARRAY[questions->0->>'id'] INTO v_course, v_skill, v_questions
      FROM public.generated_lessons WHERE id = p_lesson_id;
    END IF;
    IF v_course IS NULL OR v_course IS DISTINCT FROM p_course_id THEN RAISE EXCEPTION 'Dars kursda topilmadi.' USING ERRCODE = '22023'; END IF;
    IF COALESCE(cardinality(v_questions), 0) = 0 THEN RAISE EXCEPTION 'Darsning baholanadigan savollari topilmadi.' USING ERRCODE = '22023'; END IF;
    FOREACH v_question IN ARRAY v_questions LOOP
      IF v_question IS NULL OR NOT COALESCE((SELECT is_correct FROM public.answer_attempts
        WHERE user_id = v_uid AND course_id = v_course AND skill_id = v_skill
          AND lesson_id = p_lesson_id AND question_id = v_question
        ORDER BY created_at DESC, id DESC LIMIT 1), false) THEN
        RAISE EXCEPTION 'Dars javoblari serverda tasdiqlanmagan.' USING ERRCODE = '42501';
      END IF;
    END LOOP;
  END IF;
  INSERT INTO public.lesson_progress (user_id, lesson_id, course_id, status, progress_percent, completed_at, updated_at)
  VALUES (v_uid, p_lesson_id, v_course, 'completed', 100, now(), now())
  ON CONFLICT (user_id, lesson_id) DO UPDATE SET status = 'completed', progress_percent = 100,
    completed_at = COALESCE(public.lesson_progress.completed_at, now()), updated_at = now();
  v_award := public.award_xp(20, 'lesson_completed_' || p_lesson_id);
  PERFORM public.record_learning_activity();
  RETURN jsonb_build_object('completed', true,
    'xp_awarded', CASE WHEN (v_award->>'awarded')::BOOLEAN THEN 20 ELSE 0 END);
END;
$$;
REVOKE ALL ON FUNCTION public.complete_lesson(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_lesson(TEXT, TEXT) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
