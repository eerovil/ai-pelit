// The puzzles. Kinds (l): k write a program, v repair a broken one, e predict where the robot stops.
// g the gardens one program must work in, r the stored answer (its length is the three-star
// length), a the program the player starts from, t the task, i the first hint, q the conditions
// offered. An area's `palat` are the blocks its puzzles offer. The order is part of the saves:
// a later version may add puzzles only to the end of an area.
const Tasot = (() => {
  'use strict';
  const ALUEET = [
    {
      nimi: 'Askel askeleelta', lyhyt: 'Askeleet', palat: 'e<>pw',
      kerro: 'Robotti tekee täsmälleen sen, mitä käsket, ylhäältä alkaen ja yksi palikka kerrallaan. Se ei arvaa mitään.',
      esim: { g: '####/>.P#/####', r: 'eep', t: 'Kaksi askelta eteen ja poimi.' },
      tasot: [
        { l: 'k', g: ['#####/>..F#/#####'], r: 'eee', t: 'Vie robotti lipulle.', i: 'Laske ruudut robotista lippuun. Jokainen Eteen on yksi ruutu.' },
        { l: 'k', g: ['####/>.P#/####'], r: 'eep', t: 'Poimi porkkana.', i: 'Robotin pitää seisoa porkkanan päällä, ennen kuin se voi poimia.' },
        { l: 'k', g: ['##F/##./>..'], r: 'ee<ee', t: 'Vie robotti mutkan kautta lipulle.', i: 'Käännös pyörittää robottia paikallaan. Katso, minne sen silmät osoittavat.' },
        { l: 'k', g: ['>.P#/##.#/##K#'], r: 'eep>eew', t: 'Poimi porkkana ja kastele kuiva kasvi.', i: 'Tee ensin porkkana valmiiksi. Käänny vasta sitten.' },
        { l: 'e', g: ['...../...../>..../.....'], r: 'ee<e>e', t: 'Lue ohjelma. Mihin ruutuun robotti pysähtyy? Napauta ruutua.', i: 'Kulje ohjelma sormella läpi palikka kerrallaan.' },
        { l: 'v', g: ['##F#/##.#/>..#'], a: 'ee>ee', r: 'ee<ee', t: 'Virhejahti! Ohjelmassa on yksi väärä palikka. Korjaa se.', i: 'Aja ohjelma ja katso, minkä palikan kohdalla robotti menee vikaan.' },
        { l: 'k', g: ['>.#./#.#P/#...'], r: 'e>ee<ee<ep', t: 'Kierrä pensas ja poimi porkkana.', i: 'Jaa matka osiin: alas, sivulle, ylös.' },
        { l: 'k', g: ['>.P#/##.#/F.K#'], r: 'eep>eew>ee', t: 'Poimi, kastele ja aja lopuksi lipulle.', i: 'Kolme pientä tehtävää peräkkäin. Aja ohjelmaa välillä ja katso, mihin asti se toimii.' },
      ],
    },
    {
      nimi: 'Toista', lyhyt: 'Toisto', palat: 'e<>pwn',
      kerro: 'Kun sama asia tehdään monta kertaa, sitä ei tarvitse kirjoittaa monta kertaa. Toista-palikka tekee sisällään olevat palikat uudelleen.',
      esim: { g: '######/>PPP##/######', r: '3(ep)', t: 'Askel ja poiminta, kolme kertaa.' },
      tasot: [
        { l: 'k', g: ['#######/>.....F/#######'], r: '6(e)', t: 'Aja lipulle mahdollisimman lyhyellä ohjelmalla.', i: 'Laita yksi Eteen Toista-palikan sisään ja valitse kertojen määrä.' },
        { l: 'k', g: ['#####/>PPPP/#####'], r: '4(ep)', t: 'Poimi kaikki porkkanat.', i: 'Mitkä kaksi palikkaa toistuvat joka porkkanalla?' },
        { l: 'k', g: ['####F/###../##..#/#..##/>.###'], r: '4(e<e>)', t: 'Kiipeä portaat lipulle.', i: 'Mieti yksi porras: mitä robotti tekee, jotta se on seuraavan alussa ja katsoo samaan suuntaan?' },
        { l: 'e', g: ['...../...../.>.../.....'], r: '3(e<)', t: 'Mihin ruutuun robotti pysähtyy?', i: 'Sisällä on kaksi palikkaa. Ne tehdään molemmat joka kerralla.' },
        { l: 'k', g: ['K..K/.##./.##./K..K@00>'], r: '4(3(e)w>)', t: 'Kastele kasvi joka kulmassa.', i: 'Neliössä on neljä samanlaista sivua. Toiston sisällä voi olla toinen toisto.' },
        { l: 'v', g: ['#######/>P.P.P./#######'], a: '3(ep)', r: '3(epe)', t: 'Virhejahti! Porkkanoiden välissä on tyhjä ruutu.', i: 'Toisto on oikein, mutta sen sisältä puuttuu jotakin.' },
        { l: 'k', g: ['PPPPP/P###P/P###P/P###P/PPPPP@00>'], r: '4(4(ep)>)', t: 'Poimi porkkanat koko kehältä.', i: 'Tee ensin yksi sivu toistolla. Toista sitten sivu neljästi.' },
        { l: 'k', g: ['##K#K#K/##.#.#./>......'], r: '3(ee<eew>>ee<)', t: 'Kastele kasvit kujien päissä.', i: 'Käy yhdellä kujalla ja palaa. Robotin pitää lopuksi katsoa taas oikealle.' },
      ],
    },
    {
      nimi: 'Omat komennot', lyhyt: 'Omat', palat: 'e<>pwnA',
      kerro: 'Voit opettaa robotille uuden komennon. Kirjoita sen palikat kerran A:n alle, ja käytä A:ta ohjelmassa niin monta kertaa kuin haluat.',
      esim: { g: '#P#P/>...', r: 'eAeeA|A=<ep>>e<', t: 'A on: käy ylhäällä, poimi ja palaa.' },
      tasot: [
        { l: 'k', g: ['#P##PP/>.....'], a: '|A=<ep>>e<', r: 'eAeeeAeA|A=<ep>>e<', t: 'A on jo valmis: se käy poimimassa yläpuolelta ja palaa. Käytä sitä.', i: 'Aja porkkanan alle ja käytä sitten A:ta.' },
        { l: 'k', g: ['>PK.PK/#####P/#####K'], r: 'AeA>A|A=epew', t: 'Porkkana ja kuiva kasvi ovat aina peräkkäin. Tee niistä oma komento.', i: 'A:n alle: askel, poimi, askel, kastele.' },
        { l: 'e', g: ['...../...../...../>....'], r: 'A>A|A=ee<e', t: 'Mihin ruutuun robotti pysähtyy?', i: 'Aina kun vastaan tulee A, käy A:n palikat läpi ja palaa takaisin.' },
        { l: 'v', g: ['###P/#P.P/>P##'], a: 'AeA|A=ep>ep>', r: 'AeA|A=ep<ep>', t: 'Virhejahti! Virhe on omassa komennossa A.', i: 'Kun korjaat A:n kerran, se on korjattu kaikkialla, missä A:ta käytetään.' },
        { l: 'k', g: ['KK.KK/KK.KK/...../...KK/...KK@00>'], r: 'A3(e)A>3(e)<A|A=4(ew>)', t: 'Kastele kolme kukkapenkkiä.', i: 'Yksi penkki on pieni neliö. Tee siitä A, joka päättyy alkuruutuun.' },
        { l: 'k', omat: 2, g: ['#P##P/>..../##KK#'], r: 'ABBA|A=e<ep>>e<|B=e>ew>>e>', t: 'Nyt omia komentoja on kaksi, A ja B.', i: 'A: askel ja käynti ylhäällä. B: askel ja käynti alhaalla.' },
        { l: 'k', g: ['>PPP###/###P###/###P###/###PPPP/######P/######P/######P'], r: '2(A>A<)|A=3(ep)', t: 'Poimi pitkä porraskuja tyhjäksi.', i: 'Jokainen suora on kolmen porkkanan mittainen. Tee suorasta A.' },
      ],
    },
    {
      nimi: 'Jos ja muuten', lyhyt: 'Jos', palat: 'e<>pwnA?', q: 'PKS',
      kerro: 'Nyt samaa ohjelmaa ajetaan monessa puutarhassa. Et tiedä etukäteen, missä porkkanat ovat, joten robotin täytyy katsoa ja päättää itse.',
      esim: { g: '#####/>P.PP/#####', r: '4(e?P(p)())', t: 'Askel. Jos tässä on porkkana, poimi se.' },
      tasot: [
        { l: 'k', q: 'P', g: ['######/>PP.P./######', '######/>.P.PP/######'], r: '5(e?P(p)())', t: 'Poimi porkkanat. Saman ohjelman pitää toimia molemmissa puutarhoissa.', i: 'Tutki jokainen ruutu: askel ja sitten Jos.' },
        { l: 'k', q: 'PK', g: ['######/>PKKPP/######', '######/>KPPKP/######'], r: '5(e?P(p)(w))', t: 'Joka ruudussa on porkkana tai kuiva kasvi. Hoida ne kaikki.', i: 'Muuten-kohtaan tulee se, mitä tehdään, kun porkkanaa ei ole.' },
        { l: 'k', q: 'S', g: ['>...#/###.#/###.#/###F#', '>..../####./####F', '>./#./F.'], r: '7(?S(>)(e))', t: 'Seuraa kujaa lipulle. Kuja kääntyy aina oikealle, mutta eri kohdassa.', i: 'Jos edessä on este, käänny. Muuten aja eteen.' },
        { l: 'v', q: 'PK', g: ['#######/>KPKKPP/#######', '#######/>PPKPKK/#######'], a: '6(e?K(p)(w))', r: '6(e?K(w)(p))', t: 'Virhejahti! Robotti kastelee porkkanoita ja poimii kasveja.', i: 'Katso, mikä palikka on Jos-kohdassa ja mikä Muuten-kohdassa.' },
        { l: 'k', q: 'P', g: ['##F/##./>.P/##./##.', '##./##./>../##./##F'], r: 'ee?P(p<)(>)ee', t: 'Jos risteyksessä on porkkana, lippu on vasemmalla. Muuten se on oikealla.', i: 'Aja risteykseen. Tee sitten Jos, ja sen jälkeen kaksi askelta kummassakin tapauksessa.' },
        { l: 'e', g: ['...../..P../...../>.P../.....'], r: '4(e?P(<)())', t: 'Mihin ruutuun robotti pysähtyy? Se ei poimi mitään.', i: 'Robotti kääntyy vain porkkanan kohdalla. Muuten se jatkaa suoraan.' },
        { l: 'k', q: 'PK', g: ['#######/>P.KKP./#######', '#######/>K.P.PK/#######', '#######/>.KP.K./#######'], r: '6(e?P(p)()?K(w)())', t: 'Ruudussa voi olla porkkana, kuiva kasvi tai ei mitään.', i: 'Kaksi Jos-palikkaa peräkkäin. Muuten voi jäädä tyhjäksi.' },
      ],
    },
    {
      nimi: 'Toista kunnes', lyhyt: 'Kunnes', palat: 'e<>pwnA?@', q: 'PTKSM',
      kerro: 'Aina ei voi tietää, montako kertaa pitää toistaa. Toista kunnes jatkaa, kunnes ehto toteutuu. Varo: jos se ei toteudu koskaan, ohjelma ei lopu!',
      esim: { g: '#####/>..F#/#####', r: '@M(e)', t: 'Aja eteen, kunnes olet lipulla.' },
      tasot: [
        { l: 'k', q: 'M', g: ['######/>..F../######', '######/>....F/######', '######/>F..../######'], r: '@M(e)', t: 'Lippu on joka puutarhassa eri kohdassa. Pysähdy siihen.', i: 'Yksi Toista kunnes ja yksi Eteen riittävät.' },
        { l: 'k', q: 'SM', g: ['######/>..P#./######', '######/>P####/######', '######/>....P/######'], r: '@S(e)p', t: 'Porkkana on kujan perällä. Hae se.', i: 'Aja, kunnes edessä on este. Poimi vasta sen jälkeen.' },
        { l: 'k', q: 'TS', g: ['###/>4#/###', '###/>2#/###', '###/>5#/###'], r: 'e@T(p)', t: 'Kasassa on monta porkkanaa. Poimi kasa tyhjäksi.', i: 'Poimi, kunnes tässä ei ole porkkanaa.' },
        { l: 'e', g: ['..#../...../...../...../>....'], r: '@S(e)<@S(e)<@S(e)', t: 'Mihin ruutuun robotti pysähtyy? Aita on myös este.', i: 'Ensin robotti ajaa niin pitkälle kuin pääsee. Sitten se kääntyy.' },
        { l: 'v', q: 'SM', g: ['>..#/##.#/##F#', '>...#/###.#/#F..#', '>./#./#./#F'], a: '@M(?S(>)())', r: '@M(?S(>)(e))', t: 'Virhejahti! Tämä ohjelma ei lopu koskaan. Miksi?', i: 'Mitä robotti tekee silloin, kun edessä ei ole estettä?' },
        { l: 'k', q: 'KS', g: ['#######/>.K#..#/#######', '#######/>KK.K.K/#######', '#######/>K...##/#######'], r: '@S(e?K(w)())', t: 'Kastele kuivat kasvit. Kuja on joka kerta eri mittainen.', i: 'Toista kunnes edessä on este. Sisällä on askel ja Jos.' },
        { l: 'k', q: 'PSM', g: ['##..F/##.##/>.P##', '>.##/#.##/#P.F', 'F.P/>.P'], r: '@M(e?P(p<)(?S(>)()))', t: 'Porkkana kertoo: käänny vasemmalle. Jos sitä ei ole ja edessä on este, käänny oikealle.', i: 'Askel, sitten Jos porkkana. Muuten-kohdan sisään tulee toinen Jos.' },
      ],
    },
    {
      nimi: 'Laskuri', lyhyt: 'Laskuri', palat: 'e<>pwnA?@=+', q: 'PTKSM',
      kerro: 'Robotti muistaa yhden luvun, jonka nimi on x. Aluksi x on 0. Sitä voi kasvattaa, ja sen voi antaa toiston kertojen määräksi.',
      esim: { g: '>PPP#/###.#/###.#/###F#', r: '3(ep+1)>x(e)', t: 'Laske porkkanat, ja aja alas yhtä monta askelta.' },
      tasot: [
        { l: 'k', q: 'T', g: ['>3#/#.#/#.#/#F#/#.#/#.#', '>2#/#.#/#F#/#.#/#.#/#.#', '>4#/#.#/#.#/#.#/#F#/#.#'], a: 'e@T(p)', r: 'e@T(p+1)>x(e)', t: 'Lippu on yhtä monen askeleen päässä kuin kasassa on porkkanoita.', i: 'Kasvata x:ää joka kerta, kun poimit. Käänny ja toista x kertaa.' },
        { l: 'k', q: 'S', g: ['######/..F..#/######@12>', '######/.F..../######@11>', '#####/..F.#/#####@12>'], r: '@S(e+1)>>x(e)', t: 'Aja kujan perälle ja palaa täsmälleen alkuruutuun.', i: 'Laske askeleet mennessä. Käänny ympäri ja toista x kertaa.' },
        { l: 'v', q: 'P', g: ['>P.PP./#####./#####./#####F/#####.', '>.P..P/#####./#####F/#####./#####.', '>PP.PP/#####./#####./#####./#####F'], a: '5(e?P(p)())+1>x(e)', r: '5(e?P(p+1)())>x(e)', t: 'Virhejahti! x:n pitäisi olla poimittujen porkkanoiden määrä.', i: 'Montako kertaa x kasvaa nyt? Milloin sen pitäisi kasvaa?' },
        { l: 'k', q: 'S', g: ['F###/.###/.#>./.##./....'], r: '4(+1x(e)>)', t: 'Kierukka: jokainen suora on askelta pidempi kuin edellinen.', i: 'Kasvata x:ää ennen joka suoraa. Suora on: toista x kertaa eteen.' },
        { l: 'e', g: ['...../..>../...../...../.....'], r: '3(+1x(e)>)', t: 'Mihin ruutuun robotti pysähtyy?', i: 'x on ensin 1, sitten 2 ja lopuksi 3.' },
        { l: 'k', q: 'S', g: ['>..../####./##F#./##...'], r: '=44(x(e)>-1)', t: 'Kierukka sisäänpäin: jokainen suora on askelta lyhyempi.', i: 'Aseta x ensin neljäksi. Vähennä siitä yksi joka suoran jälkeen.' },
        { l: 'k', q: 'T', g: ['>2#/#.#/#.#/#.#/#F#/#.#/#.#', '>3#/#.#/#.#/#.#/#.#/#.#/#F#', '>P#/#.#/#F#/#.#/#.#/#.#/#.#'], r: 'e@T(p+2)>x(e)', t: 'Nyt lippuun on kaksi askelta jokaista porkkanaa kohti.', i: 'x voi kasvaa myös kahdella kerrallaan.' },
      ],
    },
    {
      nimi: 'Mestaripuutarhuri', lyhyt: 'Mestari', palat: 'e<>pwnA?@=+', q: 'PTKSM',
      kerro: 'Kaikki palikat ovat käytössäsi. Pilko iso tehtävä pieniin osiin, ja kokeile yhtä osaa kerrallaan.',
      esim: { g: '>PP#/##.#/##P#', r: '2(@S(e?P(p)())>)', t: 'Hoida suora loppuun ja käänny. Tee se kahdesti.' },
      tasot: [
        { l: 'k', g: ['>.PP/###K/###./###K', '>P##/#K##/#K##', '>P.P./####K'], r: '@S(e?P(p)())>@S(e?K(w)())', t: 'Ensin porkkanakuja, sitten kuivien kasvien kuja.', i: 'Kaksi samanlaista osaa. Välissä on yksi käännös.' },
        { l: 'k', g: ['.P.P/P##./.##P/P.P.@00>', '.PP/.#P/P#./P.P@00>', '..P.P/P###./.PP.P@00>'], r: '4(@S(e?P(p)())>)', t: 'Kierrä kehä ja poimi porkkanat. Kehä on aina erikokoinen.', i: 'Yksi sivu: aja esteelle asti ja tutki joka ruutu. Sivuja on neljä.' },
        { l: 'v', g: ['#K#K#/#.K.K/>....', '##K#K/#K.K./>....'], a: '4(eA)|A=<@S(e)w>@S(e)<', r: '4(eA)|A=<@S(e)w>>@S(e)<', t: 'Virhejahti! Kujat ovat eri mittaisia. A käy kujan perällä ja palaa.', i: 'Mihin suuntaan robotti katsoo kastelun jälkeen? Entä mihin sen pitäisi katsoa?' },
        { l: 'k', g: ['>K.K/###./###F/###./###.', '>KKK./####./####./####F/####.', '>.K/##F/##./##./##.'], q: 'PTKS', r: '@S(e?K(w+1)())>x(e)', t: 'Aja alas yhtä monta askelta kuin kastelit kasveja.', i: 'Kasvata x:ää samassa kohdassa, jossa kastelet.' },
        { l: 'e', g: ['...../.###./.###./.###./>....'], r: '=22(@S(e)<)x(e)', t: 'Mihin ruutuun robotti pysähtyy?', i: 'Alussa x on 2. Milloin sitä käytetään?' },
        { l: 'k', g: ['##F/#P./>P#', '###F/##P./#..#/>P##', '####F/###.P/##P.#/#P.##/>.###'], r: '@M(A<A>)|A=e?P(p)()', t: 'Portaat, joiden korkeutta et tiedä. Poimi matkalla kaikki porkkanat.', i: 'Tee A: askel, ja jos tässä on porkkana, poimi se. Portaassa on kaksi askelta.' },
        { l: 'k', g: ['>PK.P/####K/##F#./##.PK', '>.P/##K/F.P', '>K.#/##P#/##.#/.F.#'], r: '@M(?S(>)(e?P(p)()?K(w)()))', t: 'Viimeinen kuja: porkkanoita, kuivia kasveja ja mutkia oikealle.', i: 'Jos edessä on este, käänny. Muuten aja askel ja tutki ruutu.' },
      ],
    },
  ];
  // The area a school grade starts from; every easier area is open too.
  const ALKU = { 1: 0, 2: 0, 3: 2, 4: 2, 5: 4, 6: 4, 7: 5, 8: 5, 9: 5 };
  return { ALUEET, ALKU };
})();
