// Six original paper-cut landscapes. Sorting and pagination never shuffle a title's artwork.
export function coverIndex(title: string) {
  let hash = 2166136261
  for (const letter of title) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619)
  return (hash >>> 7) % 6
}
const landscapes = [
  // Sand dunes
  <g key="dunes">
    <path fill="#ffe1c6" d="M0 0h400v164H0z" />
    <circle cx="129" cy="69" r="39" fill="#fff8dc" />
    <path fill="#ffbd8e" d="M0 127q30-46 103-31t153-16T400 55v109H0" />
    <path fill="#ef8969" d="M0 67c110-5 156 70 283 65s100-11 117-19v51H0" />
    <path fill="#c85e55" d="M85 164c118-5 157-87 315-77v77" />
    <path fill="#944965" d="M0 119c62-18 121 16 175 45H0" />
    <path d="M305 56l9-18 11 18zM323 56l6-11 7 11z" fill="#a8564f" />
  </g>,
  // Blue summit
  <g key="summit">
    <path fill="#d4e5ff" d="M0 0h400v164H0z" />
    <circle cx="269" cy="64" r="36" fill="#fffbee" />
    <path fill="#a2bfff" d="M0 76l55-32 62 54 69-23 59 17 69-33 86 42v63H0" />
    <path fill="#668beb" d="M0 127l88-59 22 8 68-50 73 67 34 11 53-30 62 18v72H0" />
    <path fill="#ebf4ff" d="M124 66l54-40 48 44-38-19 3 11-19-12-32 26 9-16z" />
    <path fill="#4467c9" d="M0 92l42-20 76 56 60-102 7 36 32 57 43-13 50 35 90-31v54H0" />
    <path fill="#2f499e" d="M0 105l71 12 60 22 52 6 80-31 39 1 98-45v94H0" />
    <path fill="#243774" d="M0 120l96 16 103 28H0m400-41-63 24-113 17h176" />
  </g>,
  // Violet twilight
  <g key="twilight">
    <path fill="#e4dbff" d="M0 0h400v164H0z" />
    <circle fill="#fff6f2" cx="142" cy="59" r="33" />
    <path fill="#c4aff6" d="M0 65l35 9 28 10 56-6 74 28 75-51 33 9 48-18 51 24v94H0" />
    <path fill="#a28ae4" d="M0 99l70-19 55 24 61-14 48-25 96 45 70-50v104H0" />
    <path fill="#7962cb" d="M0 87l108 30 57-9 67-13 50-7 44-16 74-7v99H0" />
    <path fill="#574499" d="M0 91q96 12 197 54l98-28 105-23v70H0" />
    <path fill="#403371" d="M0 119l67 9 117 36H0m400-47-102 19-71 28h173" />
    <path fill="#574499" d="M303 90l7-32 8 32m-28 4 6-24 6 24m20-9 6-15 6 15" />
  </g>,
  // Green hills
  <g key="hills">
    <path fill="#d3efeb" d="M0 0h400v164H0z" />
    <circle cx="114" cy="65" r="29" fill="#fffde2" />
    <path fill="#91d4c4" d="M0 63q24-15 61 2t80 20q80-41 140-16t119-28v123H0" />
    <path fill="#58b19c" d="M0 105q75-52 200-9t200-28v96H0" />
    <path fill="#328578" d="M0 124q96 23 219-26t181-19v85H0" />
    <path fill="#22625e" d="M0 93q76-11 185 38t215-32v65H0" />
    <path fill="#19484b" d="M0 137q64-30 205 27H0m400-44q-61-3-185 44h185" />
    <path fill="#22625e" d="M66 105l8-53 9 54m-32-6 7-33 6 35m19 2 6-21 6 24" />
  </g>,
  // Coastal headland
  <g key="coast">
    <path fill="#bde7f4" d="M0 0h400v164H0z" />
    <circle cx="153" cy="70" r="38" fill="#fff4d5" />
    <path fill="#60bad4" d="M0 86h400v78H0z" />
    <path fill="#3392bc" d="M0 97l50-3 42 12 67 5-100 2zM400 107l-158 11-126 32H0v14h400" />
    <path fill="#e1fcff" d="M95 93h112l-34 2h-45zm27 8h62l-28 2h-11zm20 12h23l-16 1z" />
    <path fill="#27648b" d="M400 43l-29 9-33 22-51 7-33 26-29 5h175M0 41l46 34 20 29 34 20L0 132" />
    <path fill="#20456a" d="M0 92l66 27 66 18 15 27H0m400-91-24 11-19 38-66 23-45 19h154" />
    <path fill="#fff" d="M193 119l11-16v16m2 0v-12l6 12" />
    <path fill="#20456a" d="M191 121h23l-5 4h-15z" />
  </g>,
  // Mist at dawn
  <g key="dawn">
    <path fill="#ffdbde" d="M0 0h400v164H0z" />
    <circle cx="228" cy="62" r="40" fill="#fff4d2" />
    <path fill="#efa7b6" d="M0 50l45 8 51 31 36-8 28 5 56-18 91 30 93-27v93H0" />
    <path fill="#d47998" d="M0 66l92 39 52-24 71 26 103-26 82-9v92H0" />
    <path fill="#985178" d="M0 101l52-12 137 32 82-7 98-33 31-1v84H0" />
    <path fill="#673c66" d="M0 111l152 42 109-17 139-39v67H0" />
    <path fill="#492f54" d="M0 128l118 21 93 15H0m400-11-50-12-64 23h114" />
    <path
      d="M80 47q6 0 10 4 1-5 7-7m6-7q5 0 8 4 1-4 5-6m5 16q6 0 9 3 2-5 6-5"
      stroke="#985178"
      strokeWidth="1.7"
      fill="none"
      strokeLinecap="round"
    />
  </g>,
]
export function Cover({ index }: { index: number }) {
  return (
    <svg viewBox="0 0 400 164" className="cover" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      {landscapes[index]}
    </svg>
  )
}
