'use strict';
// The events: what the knob is, and what is said about what is on the screen right now.
const VESI = ['w', 'vesi H₂O'];
const AIHEET = [
  { id: 'jaa', emoji: '🧊', nimi: 'Jäätyminen', kysymys: 'Miksi vesi muuttuu jääksi?',
    saadin: ['Lämpötila', -20, 20, 10, ' °C'], selite: [VESI],
    teksti(S) {
      const ice = iced(S);
      if (S.T < 0 && ice > 0.7 && S.cold > 8) return 'Jäätä! Molekyylit värisevät paikoillaan kuusikulmioissa. Keskelle jää tyhjää, siksi jää vie enemmän tilaa kuin vesi – ja kelluu.';
      if (S.T < 0) return 'Näet ohuen siivun vettä. Pakkasessa molekyylit tarttuvat kuusikulmioiksi. Väliin jäänyt livahtaa muiden editse reunalle.';
      if (S.T === 0 && ice) return 'Tasan nollassa jää ja vesi voivat olla yhtä aikaa. Kumpaan suuntaan jatkat?';
      if (ice) return 'Jää sulaa: lämpö saa molekyylit värisemään niin kovaa, että ne irtoavat kuviosta.';
      return 'Vesi on nestettä: molekyylit ovat lähekkäin, mutta liukuvat koko ajan toistensa ohi. Vedä säädin pakkaselle!';
    } },
  { id: 'haihtuu', emoji: '💧', nimi: 'Haihtuminen', kysymys: 'Minne lätäkkö katoaa?',
    saadin: ['Veden lämpötila', 5, 90, 30, ' °C'], selite: [VESI],
    teksti(S) {
      if (!count(S, 'l')) return 'Lasi on tyhjä, mutta vesi ei hävinnyt. Se on nyt ilmassa näkymättömänä vesihöyrynä.';
      if (S.T < 20) return 'Kylmässä vedessä molekyylit ovat hitaita. Vain harva jaksaa irrota pinnasta, joten vesi haihtuu hitaasti.';
      if (S.T < 60) return 'Pinnan nopeimmat molekyylit irtoavat muista ja lentävät ilmaan. Vesi haihtuu, vaikka se ei kiehu!';
      return 'Kuumassa vedessä moni molekyyli on nopea. Siksi vesi haihtuu nyt vauhdilla ja pinta laskee.';
    } },
  { id: 'kiehuu', emoji: '🍲', nimi: 'Kiehuminen', kysymys: 'Mitä kuplien sisällä on?',
    saadin: ['Levyn teho', 0, 100, 60, ' %'], selite: [VESI],
    teksti(S, ctl) {
      if (!count(S, 'l')) return 'Kattila kiehui kuiviin. Kaikki vesi on nyt höyrynä ilmassa.';
      if (S.excess > 0) return 'Vesi kiehuu! Kuplassa on vesihöyryä. Kun kupla puhkeaa pinnalla, höyry pääsee ilmaan. Vesi pysyy 100 asteessa.';
      if (ctl * 0.13 > (S.T - 20) * 0.03 + 0.3) return 'Levy lämmittää vettä. Mitä kuumempaa vesi on, sitä kovempaa molekyylit liikkuvat.';
      return S.T > 30 ? 'Levy ei nyt riitä kiehumiseen. Lisää tehoa!' : 'Vesi on viileää ja molekyylit liikkuvat rauhallisesti. Laita levy päälle!';
    } },
  { id: 'tiivistyy', emoji: '🥤', nimi: 'Tiivistyminen', kysymys: 'Miksi kylmä lasi kastuu?',
    saadin: ['Lasin lämpötila', 0, 30, 25, ' °C'], selite: [VESI],
    teksti(S) {
      const wet = onGlass(S) > 6;
      if (S.T >= DEW && wet) return 'Lasi lämpeni. Pisaroiden molekyylit saavat vauhtia ja lentävät takaisin ilmaan: lasi kuivuu.';
      if (S.T >= DEW) return 'Ilmassa on aina vesihöyryä, jota et näe. Lämpimästä lasista molekyylit kimpoavat pois. Jäähdytä lasi!';
      if (onGlass(S) < 10) return 'Kylmä lasi hidastaa siihen osuvia molekyylejä, ja ne jäävät kiinni lasin pintaan.';
      return 'Molekyylit kerääntyvät pisaroiksi, jotka valuvat alas. Vesi ei tullut lasin läpi vaan ilmasta!';
    } },
  { id: 'palaa', emoji: '🔥', nimi: 'Palaminen', kysymys: 'Mitä tulessa tapahtuu?',
    saadin: ['Ilmaa', 0, 100, 100, ' %'], selite: [['ch4', 'metaani'], ['o2', 'happi'], ['co2', 'hiilidioksidi'], ['w', 'vesi']],
    toiminto: 'Sytytä',
    teksti(S, ctl) {
      if (S.heat > LIT && ctl < 35) return 'Tuli tarvitsee happea. Kun ilmaa on liian vähän, metaani ei kohtaa happea ja liekki sammuu.';
      if (S.heat > LIT) return 'Atomit vaihtavat paria: syntyy hiilidioksidia ja vettä sekä lämpöä ja valoa. Yhtään atomia ei katoa!';
      if (S.everLit && ctl < 35) return 'Liekki sammui, koska happea oli liian vähän. Näin tuli sammuu myös sammutuspeitteen alla.';
      if (S.everLit) return 'Liekki sammui. Nyt on ilmaa, mutta uusi liekki tarvitsee uuden kipinän.';
      return 'Kaasulieden metaani ja ilman happi vain ohittavat toisensa. Alkuun tarvitaan kuumuutta: paina Sytytä!';
    } },
  { id: 'suola', emoji: '🧂', nimi: 'Liukeneminen', kysymys: 'Mihin suola häviää?',
    saadin: ['Veden lämpötila', 5, 90, 20, ' °C'], selite: [VESI, ['na', 'natrium'], ['cl', 'kloridi']],
    teksti(S) {
      const left = count(S, 'c');
      if (S.dissolved) return 'Suola ei hävinnyt! Sen osaset ovat veden seassa niin pieninä, ettei niitä näe. Siksi vesi maistuu suolaiselta.';
      if (left > 11) return 'Vesi vetää osasia irti suolakiteen reunoilta. Plussat ja miinukset vetävät toisiaan puoleensa.';
      return S.T < 45 ? 'Vesimolekyylit ympäröivät irronneen osasen ja vievät sen mukanaan. Kokeile, mitä lämmin vesi tekee!'
        : 'Lämpimässä vedessä molekyylit liikkuvat nopeammin. Siksi ne irrottavat suolasta osasia tiuhempaan.';
    } },
];
