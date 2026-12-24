'use strict';
// The events: what the knob is, and what is said about what is on the screen right now.
const VESI = ['w', 'vesi H₂O'];
const AIHEET = [
  { id: 'jaa', emoji: '🧊', nimi: 'Jäätyminen', kysymys: 'Miksi vesi muuttuu jääksi?',
    saadin: ['Lämpötila', -20, 20, 10, ' °C'], selite: [VESI],
    teksti(S) {
      const ice = count(S, 'i'), all = S.mols.length;
      if (S.T < 0 && ice === all) return 'Jäätä! Molekyylit värisevät paikoillaan kuusikulmioissa. Väliin jää tyhjää, siksi jää vie enemmän tilaa kuin vesi – ja kelluu.';
      if (S.T < 0) return 'Pakkasessa molekyylit hidastuvat. Ne tarttuvat toisiinsa ja asettuvat säännölliseen kuvioon.';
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
      if (!count(S, 'l') && !count(S, 'b')) return 'Kattila kiehui kuiviin. Kaikki vesi on nyt höyrynä ilmassa.';
      if (S.excess > 0) return 'Vesi kiehuu! Kuplissa ei ole ilmaa vaan vesihöyryä: irti päässeitä vesimolekyylejä. Vesi ei kuumene yli sadan asteen.';
      if (ctl * 0.13 > (S.T - 20) * 0.03 + 0.3) return 'Levy lämmittää vettä. Mitä kuumempaa vesi on, sitä kovempaa molekyylit liikkuvat.';
      return S.T > 30 ? 'Levy ei nyt riitä kiehumiseen. Lisää tehoa!' : 'Vesi on viileää ja molekyylit liikkuvat rauhallisesti. Laita levy päälle!';
    } },
  { id: 'tiivistyy', emoji: '🥤', nimi: 'Tiivistyminen', kysymys: 'Miksi kylmä lasi kastuu?',
    saadin: ['Lasin lämpötila', 0, 30, 25, ' °C'], selite: [VESI],
    teksti(S) {
      const wet = count(S, 'l');
      if (S.T >= DEW && wet) return 'Lasi lämpeni. Pisaroiden molekyylit saavat vauhtia ja lentävät takaisin ilmaan: lasi kuivuu.';
      if (S.T >= DEW) return 'Ilmassa on aina vesihöyryä, jota et näe. Lämpimästä lasista molekyylit kimpoavat pois. Jäähdytä lasi!';
      if (wet < 8) return 'Kylmä lasi hidastaa siihen osuvia molekyylejä, ja ne jäävät kiinni lasin pintaan.';
      return 'Molekyylit kerääntyvät pisaroiksi, jotka valuvat alas. Vesi ei tullut lasin läpi vaan ilmasta!';
    } },
  { id: 'palaa', emoji: '🔥', nimi: 'Palaminen', kysymys: 'Mitä tulessa tapahtuu?',
    saadin: ['Ilmaa', 0, 100, 100, ' %'], selite: [['ch4', 'metaani'], ['o2', 'happi'], ['co2', 'hiilidioksidi'], ['w', 'vesi']],
    toiminto: 'Sytytä',
    teksti(S, ctl) {
      if (S.heat > LIT && ctl < 35) return 'Tuli tarvitsee happea. Kun ilmaa on liian vähän, metaani ei kohtaa happea ja liekki sammuu.';
      if (S.heat > LIT) return 'Atomit vaihtavat paria: metaanista ja hapesta tulee hiilidioksidia ja vettä. Samalla vapautuu lämpöä ja valoa. Yhtään atomia ei katoa!';
      if (S.everLit && ctl < 35) return 'Liekki sammui, koska happea oli liian vähän. Näin tuli sammuu myös sammutuspeitteen alla.';
      if (S.everLit) return 'Liekki sammui. Nyt on ilmaa, mutta uusi liekki tarvitsee uuden kipinän.';
      return 'Kaasulieden metaani ja ilman happi vain ohittavat toisensa. Alkuun tarvitaan kuumuutta: paina Sytytä!';
    } },
  { id: 'suola', emoji: '🧂', nimi: 'Liukeneminen', kysymys: 'Mihin suola häviää?',
    saadin: ['Veden lämpötila', 5, 90, 20, ' °C'], selite: [VESI, ['na', 'natrium'], ['cl', 'kloridi']],
    teksti(S) {
      const left = count(S, 'c');
      if (!left) return 'Suola ei hävinnyt! Sen osaset ovat veden seassa niin pieninä, ettei niitä näe. Siksi vesi maistuu suolaiselta.';
      if (left > 14) return 'Suolakide on kuin palikkatorni kahdenlaisista osasista. Vesimolekyylit nykivät niitä irti reunoilta.';
      return S.T < 45 ? 'Vesimolekyylit ympäröivät irronneen osasen ja vievät sen mukanaan. Kokeile, mitä lämmin vesi tekee!'
        : 'Lämpimässä vedessä molekyylit tönivät kovempaa, joten suola liukenee nopeammin.';
    } },
];
